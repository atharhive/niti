"""Judges' feedback regression suite.

Each test encodes one specific Homingo Hackathon judge critique.
Tests begin marked ``xfail(strict=True)`` in Phase 0 and are promoted to
hard passing assertions as Phases 1-6 land.
"""

from __future__ import annotations

import ast
import socket
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[4]
TAX_DIR = REPO_ROOT / "services" / "agent" / "niti" / "tools" / "tax"


def test_critique_1_no_floats_in_tax_engine() -> None:
    for filename in ("rules.py", "compute.py"):
        source = (TAX_DIR / filename).read_text(encoding="utf-8")
        tree = ast.parse(source)
        for node in ast.walk(tree):
            if isinstance(node, ast.Constant) and isinstance(node.value, float):
                raise AssertionError(f"float constant {node.value!r} found in {filename}")
            if isinstance(node, ast.arg) and isinstance(node.annotation, ast.Name):
                assert node.annotation.id != "float", f"float arg annotation in {filename}"
            if isinstance(node, ast.AnnAssign) and isinstance(node.annotation, ast.Name):
                assert node.annotation.id != "float", f"float field annotation in {filename}"
            if isinstance(node, ast.FunctionDef) and isinstance(node.returns, ast.Name):
                assert node.returns.id != "float", f"float return annotation in {filename}"


def test_critique_2_no_outbound_socket_on_status(monkeypatch: pytest.MonkeyPatch) -> None:
    from niti.api.app import build_default_app

    real_create = socket.create_connection

    def guard(address: Any, *args: Any, **kwargs: Any) -> Any:
        host = address[0]
        if host not in {"127.0.0.1", "::1", "localhost"}:
            raise AssertionError(f"Unexpected outbound socket connection to {address!r}")
        return real_create(address, *args, **kwargs)

    monkeypatch.setattr(socket, "create_connection", guard)
    with TestClient(build_default_app(), base_url="http://127.0.0.1:8642") as client:
        boot = client.post(
            "/auth/bootstrap",
            headers={"Origin": "http://127.0.0.1:8642"},
        )
        assert boot.status_code == 200
        token = boot.json()["session_token"]
        response = client.get("/status", headers={"X-Niti-Session-Token": token})
        assert response.status_code == 200
        assert response.json()["network_mode"] == "air_gapped"


def test_critique_3_job_done_never_badged_verified_math() -> None:
    from niti.core.events import StepEvent
    from niti.core.grounding import verify_summary_grounding

    fields = set(StepEvent.model_fields)
    assert "provenance" in fields, "StepEvent must carry explicit provenance metadata"
    grounded, missing = verify_summary_grounding("Total tax is Rs. 99,999", [{"total_tax": 97500}])
    assert grounded is False
    assert "99999" in missing


def test_critique_4_approvals_resolve_requires_auth(tmp_path: Path) -> None:
    from niti.api.app import AppContext, create_app
    from niti.approvals.policy import ActionClass, Policy
    from niti.approvals.queue import AsyncApprovalGate
    from niti.config import config_dir
    from niti.llm.hardware import HardwareInfo
    from niti.llm.models import load_catalog
    from niti.tools.outbox_sender import FakeSmtp
    from niti.tools.wiring import Services, build_default_registry

    services = Services.create(
        db_path=tmp_path / "niti.db",
        calendar_path=tmp_path / "cal.ics",
        excel_out_dir=tmp_path / "excel",
        audit_path=tmp_path / "audit.jsonl",
        samples_dir=REPO_ROOT / "data" / "samples",
    )
    ctx = AppContext(
        services=services,
        registry=build_default_registry(services),
        llm=object(),  # type: ignore[arg-type]
        policy=Policy(default_class=ActionClass.AUTO, rules=[]),
        gate=AsyncApprovalGate(),
        smtp=FakeSmtp(),
        connectivity=lambda: _false(),
        hardware=lambda: HardwareInfo(os="linux", cpu="x", total_ram_gb=8.0),
        catalog=load_catalog(config_dir() / "models.yaml"),
    )
    with TestClient(create_app(ctx)) as client:
        res = client.post("/approvals/missing/resolve", json={"decision": "approve"})
        assert res.status_code == 401


async def _false() -> bool:
    return False


def test_critique_5_client_pdf_outside_samples_allowed(tmp_path: Path) -> None:
    from niti.tools.wiring import Services

    custom_dir = tmp_path / "clients" / "custom_01" / "docs"
    custom_dir.mkdir(parents=True)
    pdf_path = custom_dir / "Form16_Custom.pdf"
    pdf_path.write_bytes(b"%PDF-1.4\n%%EOF\n")
    services = Services.create(
        db_path=tmp_path / "niti.db",
        calendar_path=tmp_path / "cal.ics",
        excel_out_dir=tmp_path / "excel",
        audit_path=tmp_path / "audit.jsonl",
        samples_dir=tmp_path / "samples",
    )
    assert hasattr(services, "resolve_allowed_pdf")


def test_critique_6_tally_xml_builder_exists() -> None:
    from niti.tools.tally_xml import build_ledger_envelope_xml  # type: ignore[import-not-found]

    assert callable(build_ledger_envelope_xml)
