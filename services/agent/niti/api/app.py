"""FastAPI sidecar: routes + the WebSocket event stream (P0 step 9).

The desktop app talks HTTP for state and WS for the live feed. Everything
local; the only outbound path is the outbox flush.
"""

from __future__ import annotations

import asyncio
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, ConfigDict

from niti.approvals.policy import Policy
from niti.approvals.queue import AsyncApprovalGate
from niti.config import config_dir, repo_root
from niti.core.events import EventBus, StepEvent
from niti.core.loop import AgentDeps, AgentOutcome, LLMProtocol, run_agent
from niti.core.skills import load_skills, select_skills
from niti.llm.hardware import HardwareInfo
from niti.llm.models import ModelCatalog, ModelChoice, recommend_model
from niti.tools.outbox_sender import Connectivity, SmtpSender, flush_outbox
from niti.tools.registry import ToolRegistry
from niti.tools.wiring import Services, build_default_registry

SKILLS_DIR = Path(__file__).resolve().parents[1] / "skills"


class CommandRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    instruction: str
    client_id: str | None = None
    wait: bool = False


class ResolveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: str  # approve | edit | reject
    args: dict[str, Any] | None = None


@dataclass
class JobRecord:
    id: str
    status: str = "running"  # running | done | handoff | budget_exceeded
    events: list[StepEvent] = field(default_factory=list)
    outcome: AgentOutcome | None = None

    @property
    def finished(self) -> bool:
        return self.status != "running"


@dataclass
class AppContext:
    services: Services
    registry: ToolRegistry
    llm: LLMProtocol
    policy: Policy
    gate: AsyncApprovalGate
    smtp: SmtpSender
    connectivity: Connectivity
    hardware: Callable[[], HardwareInfo]
    catalog: ModelCatalog
    model_name: str = "qwen3:4b"


def create_app(ctx: AppContext) -> FastAPI:
    app = FastAPI(title="Niti sidecar", version="0.1.0")
    jobs: dict[str, JobRecord] = {}

    async def _run_job(job_id: str, instruction: str, client_id: str | None) -> None:
        record = jobs[job_id]
        bus = EventBus()

        async def buffer(event: StepEvent) -> None:
            record.events.append(event)

        bus.subscribe(buffer)
        deps = AgentDeps(
            llm=ctx.llm,
            registry=ctx.registry,
            bus=bus,
            policy=ctx.policy,
            memory=ctx.services.memory,
            approval=ctx.gate.wait_for,
            model_name=ctx.model_name,
        )
        skills = select_skills(instruction, load_skills(SKILLS_DIR))
        known = ctx.registry.names()
        allowed = sorted({t for s in skills for t in s.allowed_tools if t in known}) or known
        outcome = await run_agent(
            instruction, deps, client_id=client_id, skills=skills, allowed_tools=allowed
        )
        record.status = outcome.status
        record.outcome = outcome

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/command")
    async def command(request: CommandRequest) -> dict[str, str]:
        job_id = uuid.uuid4().hex[:10]
        jobs[job_id] = JobRecord(id=job_id)
        task = asyncio.create_task(_run_job(job_id, request.instruction, request.client_id))
        if request.wait:
            await task
        return {"job_id": job_id}

    @app.get("/jobs/{job_id}")
    async def job_state(job_id: str) -> dict[str, Any]:
        record = jobs.get(job_id)
        if record is None:
            raise HTTPException(status_code=404, detail="unknown job")
        return {
            "id": record.id,
            "status": record.status,
            "events": [e.model_dump(mode="json") for e in record.events],
            "outcome": record.outcome.model_dump(mode="json") if record.outcome else None,
        }

    @app.get("/approvals/pending")
    async def approvals_pending() -> list[dict[str, Any]]:
        return [item.model_dump() for item in ctx.gate.pending()]

    @app.post("/approvals/{item_id}/resolve")
    async def approvals_resolve(item_id: str, request: ResolveRequest) -> dict[str, str]:
        if request.decision not in {"approve", "edit", "reject"}:
            raise HTTPException(status_code=422, detail="decision must be approve, edit or reject")
        try:
            ctx.gate.resolve(item_id, request.decision, request.args)
        except KeyError as err:
            raise HTTPException(status_code=404, detail=str(err)) from err
        return {"resolved": item_id}

    @app.get("/clients")
    async def clients() -> dict[str, Any]:
        return {
            "tracker": [e.model_dump(mode="json") for e in ctx.services.tracker.list_all()],
            "outbox": ctx.services.outbox.counts(),
        }

    @app.get("/outbox")
    async def outbox() -> dict[str, int]:
        return ctx.services.outbox.counts()

    @app.post("/outbox/flush")
    async def outbox_flush() -> dict[str, Any]:
        report = await flush_outbox(ctx.services.outbox, ctx.smtp, ctx.connectivity)
        return report.model_dump()

    @app.get("/audit")
    async def audit() -> dict[str, Any]:
        return {
            "entries": [e.model_dump() for e in ctx.services.audit.entries()],
            "verified": ctx.services.audit.verify_chain(),
        }

    @app.get("/models/recommend")
    async def models_recommend() -> dict[str, Any]:
        choice: ModelChoice = recommend_model(ctx.hardware(), ctx.catalog)
        hw = ctx.hardware()
        return {
            "hardware": hw.model_dump(),
            "recommendation": choice.model_dump(),
        }

    @app.get("/status")
    async def status() -> dict[str, Any]:
        online = await ctx.connectivity()
        counts = ctx.services.outbox.counts()
        return {
            "online": online,
            "outbox_pending": counts["approved"] + counts["draft"],
            "model": ctx.model_name,
        }

    @app.websocket("/ws")
    async def event_stream(websocket: WebSocket) -> None:
        """Stream one job's events live; client sends {"job_id": ...} first."""
        await websocket.accept()
        await websocket.send_json({"kind": "hello"})
        try:
            request = await websocket.receive_json()
            job_id = str(request.get("job_id", ""))
            index = 0
            while True:
                record = jobs.get(job_id)
                events = record.events if record else []
                while index < len(events):
                    await websocket.send_json(events[index].model_dump(mode="json"))
                    index += 1
                if record is not None and record.finished and index >= len(events):
                    break
                await asyncio.sleep(0.05)
        except WebSocketDisconnect:
            return
        await websocket.send_json({"kind": "stream_complete"})
        await websocket.close()

    return app


def build_default_app() -> FastAPI:
    """The laptop entrypoint: real Ollama client, real SMTP, sample office."""
    from niti.llm.ollama import OllamaClient
    from niti.tools.smtp import SmtpSenderImpl

    root = repo_root()
    data_local = root / "data" / "local"
    data_local.mkdir(parents=True, exist_ok=True)
    services = Services.create(
        db_path=data_local / "niti.db",
        calendar_path=data_local / "calendar.ics",
        excel_out_dir=data_local / "excel",
        audit_path=data_local / "audit.jsonl",
        samples_dir=root / "data" / "samples",
    )
    ctx = AppContext(
        services=services,
        registry=build_default_registry(services),
        llm=OllamaClient("http://localhost:11434"),
        policy=__import__("niti.approvals.policy", fromlist=["load_policy"]).load_policy(
            config_dir() / "policy.yaml"
        ),
        gate=AsyncApprovalGate(),
        smtp=SmtpSenderImpl(),
        connectivity=_real_connectivity,
        hardware=_real_hardware,
        catalog=__import__("niti.llm.models", fromlist=["load_catalog"]).load_catalog(
            config_dir() / "models.yaml"
        ),
    )
    return create_app(ctx)


async def _real_connectivity() -> bool:
    import socket

    try:
        with socket.create_connection(("1.1.1.1", 53), timeout=1.5):
            return True
    except OSError:
        return False


def _real_hardware() -> HardwareInfo:
    from niti.llm.hardware import detect_hardware

    return detect_hardware()
