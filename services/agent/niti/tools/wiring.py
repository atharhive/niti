"""Wiring: builds the real ToolRegistry over the sample office.

Every handler is audited (action + outcome) into the hash-chained log, and
every tool's rupee figures flow parser -> deterministic computation, never
through the model (ADR-0004).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from niti.audit.chain import AuditLog
from niti.config import config_dir
from niti.storage.db import MemoryStore, TrackerStore, make_engine
from niti.tools.calendar_ import add_event
from niti.tools.excel import build_computation_workbook
from niti.tools.mail import MaildirBackend
from niti.tools.outbox import OutboxStore
from niti.tools.parsers.ais import parse_ais_pdf
from niti.tools.parsers.bank import parse_bank_pdf
from niti.tools.parsers.form16 import parse_form16_pdf
from niti.tools.pdf import extract_text
from niti.tools.registry import Tool, ToolRegistry
from niti.tools.tax.compute import TaxComputation, TaxInputs, compute_tax
from niti.tools.tax.reconcile import reconcile
from niti.tools.tax.rules import TaxRules, load_rules


@dataclass
class Services:
    """Everything the tools operate on. Injectable for tests."""

    samples_dir: Path
    rules_path: Path
    audit: AuditLog
    outbox: OutboxStore
    tracker: TrackerStore
    memory: MemoryStore
    calendar_path: Path
    excel_out_dir: Path

    @classmethod
    def create(
        cls,
        db_path: Path,
        calendar_path: Path,
        excel_out_dir: Path,
        audit_path: Path,
        samples_dir: Path,
        rules_path: Path | None = None,
    ) -> Services:
        engine = make_engine(db_path)
        return cls(
            samples_dir=samples_dir,
            rules_path=rules_path or config_dir() / "tax_rules" / "FY2025-26.yaml",
            audit=AuditLog(audit_path),
            outbox=OutboxStore(engine),
            tracker=TrackerStore(engine),
            memory=MemoryStore(engine),
            calendar_path=calendar_path,
            excel_out_dir=excel_out_dir,
        )

    def client_dir(self, client_id: str) -> Path:
        folder = (self.samples_dir / client_id).resolve()
        if (
            folder.parent != self.samples_dir.resolve()
            or folder.name != client_id
            or not folder.is_dir()
        ):
            raise ValueError("Unknown sample client")
        return folder

    def sample_pdf(self, value: str) -> Path:
        path = Path(value).resolve(strict=True)
        if not path.is_relative_to(self.samples_dir.resolve()) or path.suffix.lower() != ".pdf":
            raise ValueError("Select a PDF in the sample office")
        return path

    def mailbox(self, client_id: str) -> MaildirBackend:
        return MaildirBackend(self.client_dir(client_id) / "mail")


_OBJ = "object"


def _schema(properties: dict[str, Any], required: list[str]) -> dict[str, Any]:
    return {"type": _OBJ, "properties": properties, "required": required}


def _audited(
    audit: AuditLog, name: str, handler: Callable[[dict[str, Any]], Any]
) -> Callable[[dict[str, Any]], Any]:
    """Wrap a handler so every call (success or failure) is audited."""

    def wrapped(args: dict[str, Any]) -> Any:
        try:
            data = handler(args)
        except Exception as err:  # audited, then re-raised for the registry
            audit.append(name, f"failed with {type(err).__name__}: {err}")
            raise
        audit.append(name, "ok")
        return data

    return wrapped


def _load_rules(path: Path) -> TaxRules:
    return load_rules(path)


def build_default_registry(services: Services) -> ToolRegistry:
    registry = ToolRegistry()

    def mail_search(args: dict[str, Any]) -> Any:
        backend = services.mailbox(str(args["client_id"]))
        return [summary.model_dump() for summary in backend.search(str(args["query"]))]

    def mail_read(args: dict[str, Any]) -> Any:
        backend = services.mailbox(str(args["client_id"]))
        return backend.read(str(args["message_id"])).model_dump()

    def pdf_extract(args: dict[str, Any]) -> Any:
        return {"text": extract_text(services.sample_pdf(str(args["path"])))}

    def parse_form16(args: dict[str, Any]) -> Any:
        return parse_form16_pdf(services.sample_pdf(str(args["path"]))).model_dump()

    def parse_ais(args: dict[str, Any]) -> Any:
        return parse_ais_pdf(services.sample_pdf(str(args["path"]))).model_dump()

    def parse_bank(args: dict[str, Any]) -> Any:
        return parse_bank_pdf(services.sample_pdf(str(args["path"]))).model_dump()

    def tax_reconcile(args: dict[str, Any]) -> Any:
        form16 = parse_form16_pdf(services.sample_pdf(str(args["form16_path"])))
        ais = parse_ais_pdf(services.sample_pdf(str(args["ais_path"])))
        bank = parse_bank_pdf(services.sample_pdf(str(args["bank_path"])))
        return [
            {**m.model_dump(), "difference": m.difference} for m in reconcile(form16, ais, bank)
        ]

    def tax_compute(args: dict[str, Any]) -> Any:
        form16 = parse_form16_pdf(services.sample_pdf(str(args["form16_path"])))
        rules = _load_rules(services.rules_path)
        comp = compute_tax(
            TaxInputs(
                gross_salary=form16.gross_salary,
                allowances_exempt=form16.allowances_exempt,
                perquisites=form16.perquisites,
                income_from_other_sources=form16.income_from_other_sources,
                deductions=form16.deductions,
            ),
            rules,
        )
        return comp.model_dump()

    def excel_build(args: dict[str, Any]) -> Any:
        client_id = str(args["client_id"])
        client_dir = services.client_dir(client_id)
        form16 = parse_form16_pdf(next(client_dir.glob("Form16_*.pdf")))
        ais = parse_ais_pdf(next(client_dir.glob("AIS_*.pdf")))
        bank = parse_bank_pdf(next(client_dir.glob("Bank_*.pdf")))
        rules = _load_rules(services.rules_path)
        comp: TaxComputation = compute_tax(
            TaxInputs(
                gross_salary=form16.gross_salary,
                allowances_exempt=form16.allowances_exempt,
                perquisites=form16.perquisites,
                income_from_other_sources=form16.income_from_other_sources,
                deductions=form16.deductions,
            ),
            rules,
        )
        mismatches = reconcile(form16, ais, bank)
        services.excel_out_dir.mkdir(parents=True, exist_ok=True)
        out = services.excel_out_dir / f"{client_id}_computation.xlsx"
        build_computation_workbook(
            form16.employee_name, form16.employee_pan, form16, comp, mismatches, out
        )
        return {
            "workbook_path": str(out),
            "mismatches_found": len(mismatches),
            "recommended_regime": comp.recommended_regime,
        }

    def outbox_queue(args: dict[str, Any]) -> Any:
        message = services.outbox.queue(
            to=str(args["to"]), subject=str(args["subject"]), body=str(args["body"])
        )
        return {
            "id": message.id,
            "message_id": message.message_id,
            "status": message.status,
        }

    def calendar_add(args: dict[str, Any]) -> Any:
        time_str = str(args.get("time", "09:00"))
        when = datetime.fromisoformat(f"{args['date']}T{time_str}:00")
        event = add_event(services.calendar_path, title=str(args["title"]), when=when)
        return {"uid": event.uid, "calendar_path": str(services.calendar_path)}

    def tracker_update(args: dict[str, Any]) -> Any:
        pending = [str(p) for p in args.get("pending_items", [])]
        entry = services.tracker.update(
            str(args["client_id"]), status=str(args["status"]), pending_items=pending
        )
        return {"client_id": entry.client_id, "status": entry.status}

    tools: list[Tool] = [
        Tool(
            name="mail.search",
            description="Search the client's mailbox by subject or sender.",
            parameters=_schema(
                {"client_id": {"type": "string"}, "query": {"type": "string"}},
                ["client_id", "query"],
            ),
            handler=mail_search,
        ),
        Tool(
            name="mail.read",
            description="Read one email with its attachments.",
            parameters=_schema(
                {"client_id": {"type": "string"}, "message_id": {"type": "string"}},
                ["client_id", "message_id"],
            ),
            handler=mail_read,
        ),
        Tool(
            name="pdf.extract",
            description="Extract raw text from a PDF file.",
            parameters=_schema({"path": {"type": "string"}}, ["path"]),
            handler=pdf_extract,
        ),
        Tool(
            name="parse.form16",
            description="Parse a Form 16 PDF into typed figures.",
            parameters=_schema({"path": {"type": "string"}}, ["path"]),
            handler=parse_form16,
        ),
        Tool(
            name="parse.ais",
            description="Parse an AIS PDF into typed figures.",
            parameters=_schema({"path": {"type": "string"}}, ["path"]),
            handler=parse_ais,
        ),
        Tool(
            name="parse.bank",
            description="Parse a bank statement PDF into typed transactions.",
            parameters=_schema({"path": {"type": "string"}}, ["path"]),
            handler=parse_bank,
        ),
        Tool(
            name="tax.reconcile",
            description="Compare Form 16, AIS and bank statement for mismatches.",
            parameters=_schema(
                {
                    "form16_path": {"type": "string"},
                    "ais_path": {"type": "string"},
                    "bank_path": {"type": "string"},
                },
                ["form16_path", "ais_path", "bank_path"],
            ),
            handler=tax_reconcile,
        ),
        Tool(
            name="tax.compute",
            description="Compute old vs new regime tax from a Form 16 (draft for CA review).",
            parameters=_schema({"form16_path": {"type": "string"}}, ["form16_path"]),
            handler=tax_compute,
        ),
        Tool(
            name="excel.build_computation",
            description="Build the computation workbook for a client from their documents.",
            parameters=_schema({"client_id": {"type": "string"}}, ["client_id"]),
            handler=excel_build,
        ),
        Tool(
            name="outbox.queue_email",
            description="Queue an email draft for CA approval. Nothing is sent directly.",
            parameters=_schema(
                {
                    "to": {"type": "string"},
                    "subject": {"type": "string"},
                    "body": {"type": "string"},
                },
                ["to", "subject", "body"],
            ),
            handler=outbox_queue,
        ),
        Tool(
            name="calendar.add_event",
            description="Add a follow-up to the local calendar.",
            parameters=_schema(
                {
                    "title": {"type": "string"},
                    "date": {"type": "string"},
                    "time": {"type": "string"},
                },
                ["title", "date"],
            ),
            handler=calendar_add,
        ),
        Tool(
            name="tracker.update",
            description="Update the client tracker status and pending items.",
            parameters=_schema(
                {
                    "client_id": {"type": "string"},
                    "status": {"type": "string"},
                    "pending_items": {"type": "array", "items": {"type": "string"}},
                },
                ["client_id", "status"],
            ),
            handler=tracker_update,
        ),
    ]

    for tool in tools:
        registry.register(
            Tool(
                name=tool.name,
                description=tool.description,
                parameters=tool.parameters,
                handler=_audited(services.audit, tool.name, tool.handler),
            )
        )
    return registry
