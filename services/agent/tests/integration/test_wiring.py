"""Wiring: the REAL tool registry over the synthetic sample office.

Integration slice — runs the shipped tools against data/samples with a
temporary SQLite and audit log. No model, no network.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from niti.domain import GroundTruth
from niti.tools.wiring import Services, build_default_registry

SAMPLES = Path(__file__).resolve().parents[4] / "data" / "samples"
CLIENT_DIR = SAMPLES / "client_01"


@pytest.fixture()
def services(tmp_path: Path) -> Services:
    return Services.create(
        db_path=tmp_path / "niti.db",
        calendar_path=tmp_path / "calendar.ics",
        excel_out_dir=tmp_path / "excel",
        audit_path=tmp_path / "audit.jsonl",
        samples_dir=SAMPLES,
    )


@pytest.fixture()
def truth() -> GroundTruth:
    return GroundTruth.model_validate_json((CLIENT_DIR / "truth.json").read_text())


def run_tool(registry, name: str, args: dict) -> dict:
    result = registry.run(name, args)
    assert result.ok, f"{name} failed: {result.error}"
    return result.data


class TestMail:
    def test_search_finds_the_form16_email(self, services, truth) -> None:
        reg = build_default_registry(services)
        hits = run_tool(reg, "mail.search", {"client_id": "client_01", "query": "Form 16"})
        assert len(hits) == 1
        assert hits[0]["subject"] == "Form 16 - FY 2025-26"

    def test_read_returns_pdf_attachment(self, services, truth) -> None:
        reg = build_default_registry(services)
        hits = run_tool(reg, "mail.search", {"client_id": "client_01", "query": "Form 16"})
        message = run_tool(
            reg, "mail.read", {"client_id": "client_01", "message_id": hits[0]["message_id"]}
        )
        assert message["attachments"][0]["filename"] == "Form16_TEST_Alpha_Sharma.pdf"


class TestParsers:
    def test_parse_form16_matches_truth(self, services, truth) -> None:
        reg = build_default_registry(services)
        parsed = run_tool(
            reg, "parse.form16", {"path": str(CLIENT_DIR / "Form16_TEST_Alpha_Sharma.pdf")}
        )
        assert parsed == json.loads(truth.form16.model_dump_json())


class TestTax:
    def test_reconcile_finds_the_demo_mismatch(self, services, truth) -> None:
        reg = build_default_registry(services)
        mismatches = run_tool(
            reg,
            "tax.reconcile",
            {
                "form16_path": str(CLIENT_DIR / "Form16_TEST_Alpha_Sharma.pdf"),
                "ais_path": str(CLIENT_DIR / "AIS_TEST_Alpha_Sharma.pdf"),
                "bank_path": str(CLIENT_DIR / "Bank_TEST_Alpha_Sharma.pdf"),
            },
        )
        assert [m["field"] for m in mismatches] == ["savings_interest"]
        assert mismatches[0]["difference"] == 14_200

    def test_compute_reproduces_truth_regime_totals(self, services, truth) -> None:
        from niti.tools.tax.compute import TaxInputs, compute_tax
        from niti.tools.tax.rules import load_rules

        reg = build_default_registry(services)
        got = run_tool(
            reg, "tax.compute", {"form16_path": str(CLIENT_DIR / "Form16_TEST_Alpha_Sharma.pdf")}
        )

        f = truth.form16
        expected = compute_tax(
            TaxInputs(
                gross_salary=f.gross_salary,
                allowances_exempt=f.allowances_exempt,
                perquisites=f.perquisites,
                income_from_other_sources=f.income_from_other_sources,
                deductions=f.deductions,
            ),
            load_rules(services.rules_path),
        )
        assert got["new"]["total_tax"] == expected.new.total_tax
        assert got["old"]["total_tax"] == expected.old.total_tax
        assert got["recommended_regime"] == expected.recommended_regime


class TestOutputs:
    def test_excel_builds_the_workbook(self, services) -> None:
        from openpyxl import load_workbook

        reg = build_default_registry(services)
        result = run_tool(reg, "excel.build_computation", {"client_id": "client_01"})
        out = Path(result["workbook_path"])
        assert out.exists()
        wb = load_workbook(out)
        assert "DRAFT FOR CA REVIEW" in wb["Computation"]["A1"].value
        assert result["mismatches_found"] == 1

    def test_outbox_queues_a_draft(self, services) -> None:
        reg = build_default_registry(services)
        result = run_tool(
            reg,
            "outbox.queue_email",
            {
                "to": "alpha@example.test",
                "subject": "Clarification",
                "body": "Please confirm the interest.",
            },
        )
        assert result["status"] == "draft"
        assert services.outbox.counts()["draft"] == 1

    def test_calendar_adds_event(self, services) -> None:
        from niti.tools.calendar_ import read_events

        reg = build_default_registry(services)
        run_tool(
            reg,
            "calendar.add_event",
            {"title": "Follow up: Sharma", "date": "2026-12-08", "time": "10:30"},
        )
        events = read_events(services.calendar_path)
        assert events[0].title == "Follow up: Sharma"

    def test_tracker_updates_status(self, services) -> None:
        reg = build_default_registry(services)
        run_tool(
            reg,
            "tracker.update",
            {
                "client_id": "client_01",
                "status": "itr_drafted",
                "pending_items": ["email approval"],
            },
        )
        entry = services.tracker.get("client_01")
        assert entry is not None and entry.status == "itr_drafted"


class TestAudit:
    def test_every_tool_call_lands_in_the_audit_chain(self, services) -> None:
        reg = build_default_registry(services)
        run_tool(reg, "pdf.extract", {"path": str(CLIENT_DIR / "Form16_TEST_Alpha_Sharma.pdf")})
        actions = [e.action for e in services.audit.entries()]
        assert "pdf.extract" in actions
        assert services.audit.verify_chain() is True

    def test_failed_calls_are_audited_too(self, services) -> None:
        reg = build_default_registry(services)
        result = reg.run("parse.form16", {"path": "/nonexistent.pdf"})
        assert result.ok is False
        entries = services.audit.entries()
        assert entries[-1].action == "parse.form16"
        assert "failed" in entries[-1].detail
