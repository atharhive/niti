"""The sidecar API: command a job, watch it live, approve, flush, verify."""

from __future__ import annotations

import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from niti.api.app import AppContext, create_app
from niti.approvals.policy import ActionClass, Policy, PolicyRule
from niti.approvals.queue import AsyncApprovalGate
from niti.config import config_dir
from niti.llm.hardware import HardwareInfo
from niti.llm.models import load_catalog
from niti.llm.ollama import ChatResponse, ToolCall
from niti.tools.outbox_sender import FakeSmtp
from niti.tools.wiring import Services, build_default_registry

SAMPLES = Path(__file__).resolve().parents[4] / "data" / "samples"


class ScriptedLLM:
    def __init__(self, responses: list[ChatResponse]) -> None:
        self.responses = list(responses)
        self.i = 0

    async def chat(self, model, messages, tools=None, think=False) -> ChatResponse:
        item = self.responses[self.i]
        self.i += 1
        return item


class FakeConnectivity:
    def __init__(self, online: bool) -> None:
        self.online = online

    async def __call__(self) -> bool:
        return self.online


DEMO_HARDWARE = HardwareInfo.model_validate(
    {
        "os": "linux",
        "cpu": "DemoCPU",
        "total_ram_gb": 16.0,
        "gpu_vendor": "nvidia",
        "gpu_model": "RTX 2050",
        "vram_gb": 4.0,
        "apple_silicon": False,
        "detection_failures": [],
    }
)


def make_ctx(tmp_path: Path, llm: ScriptedLLM) -> AppContext:
    services = Services.create(
        db_path=tmp_path / "niti.db",
        calendar_path=tmp_path / "calendar.ics",
        excel_out_dir=tmp_path / "excel",
        audit_path=tmp_path / "audit.jsonl",
        samples_dir=SAMPLES,
    )
    policy = Policy(
        default_class=ActionClass.AUTO,
        rules=[
            PolicyRule(
                tool="*", action="outbox.queue_email", action_class=ActionClass.NEEDS_APPROVAL
            )
        ],
    )
    return AppContext(
        services=services,
        registry=build_default_registry(services),
        llm=llm,
        policy=policy,
        gate=AsyncApprovalGate(),
        smtp=FakeSmtp(),
        connectivity=FakeConnectivity(online=True),
        hardware=lambda: DEMO_HARDWARE,
        catalog=load_catalog(config_dir() / "models.yaml"),
    )


class TestBasicRoutes:
    def test_health(self, tmp_path: Path) -> None:
        with TestClient(create_app(make_ctx(tmp_path, ScriptedLLM([])))) as client:
            assert client.get("/health").json() == {"status": "ok"}

    def test_status_reports_offline_and_outbox(self, tmp_path: Path) -> None:
        ctx = make_ctx(tmp_path, ScriptedLLM([]))
        ctx.connectivity = FakeConnectivity(online=False)
        with TestClient(create_app(ctx)) as client:
            body = client.get("/status").json()
            assert body["online"] is False
            assert body["outbox_pending"] == 0

    def test_model_recommendation_for_the_demo_laptop(self, tmp_path: Path) -> None:
        with TestClient(create_app(make_ctx(tmp_path, ScriptedLLM([])))) as client:
            body = client.get("/models/recommend").json()
            assert body["recommendation"]["tier_id"] == "standard"
            assert body["recommendation"]["text_model"] == "qwen3:4b"
            assert body["hardware"]["gpu_model"] == "RTX 2050"


class TestCommandJob:
    def test_wait_mode_runs_the_whole_job(self, tmp_path: Path) -> None:
        llm = ScriptedLLM(
            [
                ChatResponse(content="1. Build the computation"),
                ChatResponse(
                    tool_calls=[
                        ToolCall(
                            name="excel.build_computation", arguments={"client_id": "client_01"}
                        )
                    ]
                ),
                ChatResponse(content="Computation sheet built; one mismatch found."),
            ]
        )
        with TestClient(create_app(make_ctx(tmp_path, llm))) as client:
            response = client.post(
                "/command",
                json={"instruction": "prep the ITR", "client_id": "client_01", "wait": True},
            )
            job_id = response.json()["job_id"]
            state = client.get(f"/jobs/{job_id}").json()
            assert state["status"] == "done"
            kinds = [e["kind"] for e in state["events"]]
            assert kinds[0] == "plan"
            assert "job_done" in kinds
            # the real excel tool ran over the samples
            assert state["outcome"]["summary"].startswith("Computation sheet")

    def test_approval_flow_end_to_end(self, tmp_path: Path) -> None:
        llm = ScriptedLLM(
            [
                ChatResponse(content="1. Draft the clarification email"),
                ChatResponse(
                    tool_calls=[
                        ToolCall(
                            name="outbox.queue_email",
                            arguments={
                                "to": "alpha@example.test",
                                "subject": "Interest figure",
                                "body": "Please confirm.",
                            },
                        )
                    ]
                ),
                ChatResponse(content="Draft queued after approval."),
            ]
        )
        ctx = make_ctx(tmp_path, llm)
        with TestClient(create_app(ctx)) as client:
            job_id = client.post(
                "/command", json={"instruction": "draft the email", "client_id": "client_01"}
            ).json()["job_id"]

            deadline = time.time() + 10
            while time.time() < deadline:
                pending = client.get("/approvals/pending").json()
                if pending:
                    break
                time.sleep(0.05)
            assert pending, "approval request never arrived"
            item = pending[0]
            assert item["tool_name"] == "outbox.queue_email"

            resolved = client.post(f"/approvals/{item['id']}/resolve", json={"decision": "approve"})
            assert resolved.json() == {"resolved": item["id"]}

            deadline = time.time() + 10
            while time.time() < deadline:
                state = client.get(f"/jobs/{job_id}").json()
                if state["status"] != "running":
                    break
                time.sleep(0.05)
            assert state["status"] == "done"
            # the approved draft reached the outbox
            assert ctx.services.outbox.counts()["draft"] == 1

    def test_rejected_approval_leaves_no_draft(self, tmp_path: Path) -> None:
        llm = ScriptedLLM(
            [
                ChatResponse(content="1. Draft the email"),
                ChatResponse(
                    tool_calls=[
                        ToolCall(
                            name="outbox.queue_email",
                            arguments={"to": "a@x.test", "subject": "s", "body": "b"},
                        )
                    ]
                ),
                ChatResponse(content="Understood, skipping the email."),
            ]
        )
        ctx = make_ctx(tmp_path, llm)
        with TestClient(create_app(ctx)) as client:
            job_id = client.post("/command", json={"instruction": "draft it"}).json()["job_id"]
            deadline = time.time() + 10
            while time.time() < deadline:
                if client.get("/approvals/pending").json():
                    break
                time.sleep(0.05)
            item = client.get("/approvals/pending").json()[0]
            client.post(f"/approvals/{item['id']}/resolve", json={"decision": "reject"})
            deadline = time.time() + 10
            while time.time() < deadline:
                state = client.get(f"/jobs/{job_id}").json()
                if state["status"] != "running":
                    break
                time.sleep(0.05)
            assert state["status"] == "done"
            assert ctx.services.outbox.counts()["draft"] == 0


class TestOutboxAndAudit:
    def test_flush_sends_approved_drafts(self, tmp_path: Path) -> None:
        ctx = make_ctx(tmp_path, ScriptedLLM([]))
        msg = ctx.services.outbox.queue(to="a@x.test", subject="s", body="b")
        ctx.services.outbox.approve(msg.id if msg.id is not None else -1)
        with TestClient(create_app(ctx)) as client:
            report = client.post("/outbox/flush").json()
        assert report == {"sent": 1, "offline": False}
        assert ctx.smtp.sent[0].subject == "s"  # type: ignore[attr-defined]

    def test_audit_verifies_over_http(self, tmp_path: Path) -> None:
        ctx = make_ctx(tmp_path, ScriptedLLM([]))
        ctx.services.audit.append("pdf.extract", "smoke")
        with TestClient(create_app(ctx)) as client:
            body = client.get("/audit").json()
        assert body["verified"] is True
        assert body["entries"][0]["action"] == "pdf.extract"


class TestWebsocket:
    def test_stream_replays_job_events(self, tmp_path: Path) -> None:
        llm = ScriptedLLM(
            [
                ChatResponse(content="1. Build it"),
                ChatResponse(
                    tool_calls=[
                        ToolCall(
                            name="tracker.update",
                            arguments={"client_id": "client_01", "status": "itr_drafted"},
                        )
                    ]
                ),
                ChatResponse(content="done"),
            ]
        )
        with TestClient(create_app(make_ctx(tmp_path, llm))) as client:
            job_id = client.post(
                "/command", json={"instruction": "update tracker", "wait": True}
            ).json()["job_id"]
            with client.websocket_connect("/ws") as ws:
                hello = ws.receive_json()
                assert hello["kind"] == "hello"
                ws.send_json({"job_id": job_id})
                kinds = []
                while True:
                    event = ws.receive_json()
                    if event["kind"] == "stream_complete":
                        break
                    kinds.append(event["kind"])
                assert kinds[0] == "plan"
                assert "job_done" in kinds


@pytest.mark.parametrize("path", ["/jobs/missing", "/approvals/nope/resolve"])
def test_unknown_ids_are_404(tmp_path: Path, path: str) -> None:
    with TestClient(create_app(make_ctx(tmp_path, ScriptedLLM([])))) as client:
        if path.endswith("resolve"):
            response = client.post(path, json={"decision": "approve"})
        else:
            response = client.get(path)
        assert response.status_code == 404
