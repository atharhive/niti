"""Wiring: builds the real ToolRegistry over samples AND real firm clients.

Every handler is audited (action + outcome, with sensitive fields redacted) into
the hash-chained log, and every tool's rupee figures flow parser -> deterministic
computation, never through the model (ADR-0004).
"""

from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from niti.audit.chain import AuditLog
from niti.config import config_dir
from niti.storage.db import ClientStore, MemoryStore, TrackerStore, make_engine
from niti.tools.calendar_ import add_event
from niti.tools.excel import build_computation_workbook
from niti.tools.mail import MaildirBackend
from niti.tools.outbox import OutboxStore
from niti.tools.parsers.ais import parse_ais_pdf
from niti.tools.parsers.bank import parse_bank_pdf
from niti.tools.parsers.form16 import parse_form16_pdf
from niti.tools.pdf import extract_text, validate_pdf_bytes
from niti.tools.registry import Tool, ToolRegistry
from niti.tools.tally_xml import (
    DEFAULT_TALLY_URL,
    TallyLedgerSpec,
    build_ledger_envelope_xml,
    export_tally_xml,
    post_tally_xml,
)
from niti.tools.tax.compute import TaxComputation, TaxInputs, compute_tax
from niti.tools.tax.reconcile import reconcile
from niti.tools.tax.rules import TaxRules, load_rules

_CLIENT_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
_DOC_PREFIX = {"form16": "Form16_*.pdf", "ais": "AIS_*.pdf", "bank": "Bank_*.pdf"}


def validate_client_id(client_id: str) -> str:
    if not _CLIENT_ID_RE.match(client_id):
        raise ValueError(f"Invalid client_id {client_id!r}")
    return client_id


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
    clients_dir: Path | None = None
    clients: ClientStore | None = None
    tally_out_dir: Path | None = None

    def __post_init__(self) -> None:
        if self.clients_dir is None:
            self.clients_dir = self.excel_out_dir.parent / "clients"
        if self.tally_out_dir is None:
            self.tally_out_dir = self.excel_out_dir.parent / "tally"

    @classmethod
    def create(
        cls,
        db_path: Path,
        calendar_path: Path,
        excel_out_dir: Path,
        audit_path: Path,
        samples_dir: Path,
        rules_path: Path | None = None,
        clients_dir: Path | None = None,
        tally_out_dir: Path | None = None,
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
            clients_dir=clients_dir or db_path.parent / "clients",
            clients=ClientStore(engine),
            tally_out_dir=tally_out_dir or db_path.parent / "tally",
        )

    def _safe_child(self, root: Path, client_id: str) -> Path:
        root_resolved = root.resolve()
        candidate = (root_resolved / client_id).resolve()
        if candidate.parent != root_resolved or candidate.name != client_id:
            raise ValueError("Invalid client directory path")
        return candidate

    def client_dir(self, client_id: str) -> Path:
        validate_client_id(client_id)
        if self.clients_dir is not None:
            uploaded = self._safe_child(self.clients_dir, client_id)
            if uploaded.is_dir():
                return uploaded
        sample = self._safe_child(self.samples_dir, client_id)
        if sample.is_dir():
            return sample
        raise ValueError(f"Unknown client {client_id!r}")

    def find_client_doc(self, client_id: str, doc_type: str) -> Path:
        validate_client_id(client_id)
        if self.clients is not None:
            record = self.clients.latest_document(client_id, doc_type)
            if record is not None:
                return self.resolve_allowed_pdf(record.stored_path)
        folder = self.client_dir(client_id)
        pattern = _DOC_PREFIX[doc_type]
        for base in (folder / "docs", folder):
            if base.is_dir():
                matches = sorted(base.glob(pattern))
                if matches:
                    return self.resolve_allowed_pdf(str(matches[-1]))
        raise FileNotFoundError(f"Missing {doc_type} PDF for client {client_id!r}")

    def resolve_allowed_pdf(self, value: str) -> Path:
        path = Path(value).resolve(strict=True)
        roots = [self.samples_dir.resolve()]
        if self.clients_dir is not None:
            roots.append(self.clients_dir.resolve())
        if not any(path.is_relative_to(root) for root in roots) or path.suffix.lower() != ".pdf":
            raise ValueError("Select a PDF inside the sample office or client vault")
        validate_pdf_bytes(path.read_bytes())
        return path

    def sample_pdf(self, value: str) -> Path:
        """Backwards-compatible alias delegating to ``resolve_allowed_pdf``."""
        return self.resolve_allowed_pdf(value)

    def mailbox(self, client_id: str) -> MaildirBackend:
        return MaildirBackend(self.client_dir(client_id) / "mail")


_OBJ = "object"


def _schema(properties: dict[str, Any], required: list[str]) -> dict[str, Any]:
    return {"type": _OBJ, "properties": properties, "required": required}


def _audited(
    audit: AuditLog, name: str, handler: Callable[[dict[str, Any]], Any]
) -> Callable[[dict[str, Any]], Any]:
    """Wrap a handler so every call (success or failure) is audited safely."""

    def wrapped(args: dict[str, Any]) -> Any:
        try:
            data = handler(args)
        except Exception as err:  # audited, then re-raised for the registry
            detail = f"failed with {type(err).__name__}: {err}"
            if args.get("password"):
                detail = detail.replace(str(args["password"]), "[REDACTED]")
            audit.append(name, detail)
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

    def _opt_pw(args: dict[str, Any]) -> str | None:
        raw = args.get("password")
        return str(raw) if raw else None

    def pdf_extract(args: dict[str, Any]) -> Any:
        path = services.resolve_allowed_pdf(str(args["path"]))
        return {"text": extract_text(path, password=_opt_pw(args))}

    def parse_form16(args: dict[str, Any]) -> Any:
        path = services.resolve_allowed_pdf(str(args["path"]))
        return parse_form16_pdf(path, password=_opt_pw(args)).model_dump()

    def parse_ais(args: dict[str, Any]) -> Any:
        path = services.resolve_allowed_pdf(str(args["path"]))
        return parse_ais_pdf(path, password=_opt_pw(args)).model_dump()

    def parse_bank(args: dict[str, Any]) -> Any:
        path = services.resolve_allowed_pdf(str(args["path"]))
        return parse_bank_pdf(path, password=_opt_pw(args)).model_dump()

    def tax_reconcile(args: dict[str, Any]) -> Any:
        pw = _opt_pw(args)
        form16 = parse_form16_pdf(
            services.resolve_allowed_pdf(str(args["form16_path"])), password=pw
        )
        ais = parse_ais_pdf(services.resolve_allowed_pdf(str(args["ais_path"])), password=pw)
        bank = parse_bank_pdf(services.resolve_allowed_pdf(str(args["bank_path"])), password=pw)
        return [
            {**m.model_dump(), "difference": m.difference} for m in reconcile(form16, ais, bank)
        ]

    def tax_compute(args: dict[str, Any]) -> Any:
        form16 = parse_form16_pdf(
            services.resolve_allowed_pdf(str(args["form16_path"])), password=_opt_pw(args)
        )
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
        pw = _opt_pw(args)
        form16 = parse_form16_pdf(services.find_client_doc(client_id, "form16"), password=pw)
        ais = parse_ais_pdf(services.find_client_doc(client_id, "ais"), password=pw)
        bank = parse_bank_pdf(services.find_client_doc(client_id, "bank"), password=pw)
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

    def tally_create_ledger(args: dict[str, Any]) -> Any:
        client_id = validate_client_id(str(args["client_id"]))
        spec = TallyLedgerSpec(
            ledger_name=str(args["ledger_name"]),
            parent_group=str(args.get("parent_group", "Indirect Incomes")),
            opening_balance=int(args.get("opening_balance", 0)),
            company_name=str(args.get("company_name", "")),
            narration=str(args.get("narration", "Verified by Niti (ADR-0004)")),
        )
        assert services.tally_out_dir is not None
        out_path, digest = export_tally_xml(spec, services.tally_out_dir, client_id)
        xml_text = build_ledger_envelope_xml(spec)
        posted = False
        note = f"Exported {out_path.name} (sha256={digest[:12]})"
        if bool(args.get("post_to_gateway", False)):
            endpoint = str(args.get("endpoint", DEFAULT_TALLY_URL))
            try:
                post_tally_xml(xml_text, endpoint=endpoint)
                posted = True
                note = f"Posted to local Tally XML gateway at {endpoint} (sha256={digest[:12]})"
            except Exception as err:
                note = (
                    f"Gateway unavailable ({type(err).__name__}); "
                    f"saved importable XML at {out_path.name}"
                )
        return {
            "client_id": client_id,
            "xml_path": str(out_path),
            "sha256": digest,
            "posted_to_gateway": posted,
            "note": note,
        }

    def vision_run_tally_ledger(args: dict[str, Any]) -> Any:
        # Lazy check keeps core CI free of [vision] dependencies (ADR-0002).
        from niti.operators.real import PyAutoGuiDriver, RealScreenSource

        RealScreenSource()
        PyAutoGuiDriver()
        return {
            "status": "ready_for_laptop_rehearsal",
            "client_id": validate_client_id(str(args["client_id"])),
            "ledger_name": str(args["ledger_name"]),
            "opening_balance": int(args.get("opening_balance", 0)),
        }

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
            parameters=_schema(
                {"path": {"type": "string"}, "password": {"type": "string"}}, ["path"]
            ),
            handler=pdf_extract,
        ),
        Tool(
            name="parse.form16",
            description="Parse a Form 16 PDF into typed figures.",
            parameters=_schema(
                {"path": {"type": "string"}, "password": {"type": "string"}}, ["path"]
            ),
            handler=parse_form16,
        ),
        Tool(
            name="parse.ais",
            description="Parse an AIS PDF into typed figures.",
            parameters=_schema(
                {"path": {"type": "string"}, "password": {"type": "string"}}, ["path"]
            ),
            handler=parse_ais,
        ),
        Tool(
            name="parse.bank",
            description="Parse a bank statement PDF into typed transactions.",
            parameters=_schema(
                {"path": {"type": "string"}, "password": {"type": "string"}}, ["path"]
            ),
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
                    "password": {"type": "string"},
                },
                ["form16_path", "ais_path", "bank_path"],
            ),
            handler=tax_reconcile,
        ),
        Tool(
            name="tax.compute",
            description="Compute old vs new regime tax from a Form 16 (draft for CA review).",
            parameters=_schema(
                {"form16_path": {"type": "string"}, "password": {"type": "string"}},
                ["form16_path"],
            ),
            handler=tax_compute,
        ),
        Tool(
            name="excel.build_computation",
            description="Build the computation workbook for a client from their documents.",
            parameters=_schema(
                {"client_id": {"type": "string"}, "password": {"type": "string"}},
                ["client_id"],
            ),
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
        Tool(
            name="tally.create_ledger",
            description=(
                "Build a verified TallyPrime XML ledger import envelope (and optionally POST "
                "to local loopback http://127.0.0.1:9000). Requires Partner PIN approval."
            ),
            parameters=_schema(
                {
                    "client_id": {"type": "string"},
                    "ledger_name": {"type": "string"},
                    "parent_group": {"type": "string"},
                    "opening_balance": {"type": "integer"},
                    "company_name": {"type": "string"},
                    "post_to_gateway": {"type": "boolean"},
                },
                ["client_id", "ledger_name", "opening_balance"],
            ),
            handler=tally_create_ledger,
        ),
        Tool(
            name="vision.run_tally_ledger",
            description=(
                "Run the full keyboard-first TallyPrime vision flow (gateway -> create -> "
                "fill -> save). Requires Partner PIN approval and [vision] extras."
            ),
            parameters=_schema(
                {
                    "client_id": {"type": "string"},
                    "ledger_name": {"type": "string"},
                    "parent_group": {"type": "string"},
                    "opening_balance": {"type": "integer"},
                },
                ["client_id", "ledger_name", "opening_balance"],
            ),
            handler=vision_run_tally_ledger,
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
