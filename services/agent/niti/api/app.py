"""FastAPI sidecar: routes + the WebSocket event stream (P0 step 9).

The desktop app talks HTTP for state and WS for the live feed. Everything
local; the only outbound path is the outbox flush.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict
from starlette.middleware.base import RequestResponseEndpoint
from starlette.middleware.trustedhost import TrustedHostMiddleware

from niti.approvals.policy import ActionClass, Policy, classify
from niti.approvals.queue import AsyncApprovalGate
from niti.config import config_dir, repo_root
from niti.core.events import EventBus, StepEvent
from niti.core.loop import AgentDeps, AgentOutcome, LLMProtocol, run_agent
from niti.core.skills import load_skills, select_skills
from niti.llm.hardware import HardwareInfo
from niti.llm.models import ModelCatalog, ModelChoice, recommend_model
from niti.llm.ollama import ToolCall
from niti.security.auth import PartnerAuthStore, SessionAuthManager
from niti.security.egress import passive_connectivity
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
    expected_payload_sha256: str | None = None


class PinRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pin: str


class CreateClientRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    client_id: str
    display_name: str
    pan: str | None = None


class TallyLedgerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    client_id: str = "client_01"
    ledger_name: str
    parent_group: str = "Sundry Debtors"
    opening_balance: int = 0
    company_name: str = ""
    mode: str = "xml"  # xml | vision
    post_to_gateway: bool = False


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
    auth: SessionAuthManager | None = None


def create_app(ctx: AppContext) -> FastAPI:
    app = FastAPI(title="Niti sidecar", version="0.1.0")
    auth = ctx.auth or SessionAuthManager(
        PartnerAuthStore(ctx.services.audit.path.parent / "auth.json")
    )
    ctx.auth = auth
    origins = [
        "http://127.0.0.1:8642",
        "http://localhost:8642",
        "http://127.0.0.1:1420",
        "http://localhost:1420",
    ]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=["GET", "POST"],
        allow_headers=[
            "Content-Type",
            "X-Niti-Session-Token",
            "X-Niti-Approval-Token",
            "X-Niti-PDF-Password",
        ],
    )

    _PUBLIC_EXACT = {"/health", "/auth/bootstrap", "/", "/index.html"}
    _API_PREFIXES = (
        "/command",
        "/jobs/",
        "/approvals/",
        "/clients",
        "/outbox",
        "/audit",
        "/models/",
        "/status",
        "/voice/",
        "/tally/",
        "/sample-run",
        "/sample-workbook",
        "/auth/",
    )

    @app.middleware("http")
    async def check_origin_and_session(
        request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        origin = request.headers.get("origin")
        if origin is not None and origin not in origins:
            return JSONResponse({"detail": "Untrusted browser origin"}, status_code=403)
        path = request.url.path
        if request.method == "OPTIONS" or path in _PUBLIC_EXACT:
            return await call_next(request)
        if path.startswith(_API_PREFIXES):
            token = request.headers.get("x-niti-session-token") or request.query_params.get(
                "session_token"
            )
            if not auth.verify_session(token):
                return JSONResponse(
                    {"detail": "Missing or invalid X-Niti-Session-Token"},
                    status_code=401,
                )
        return await call_next(request)

    def _require_approval_token(request: Request, action_label: str) -> None:
        token = request.headers.get("x-niti-approval-token")
        if not auth.verify_approval(token):
            ctx.services.audit.append(
                "approval.auth_failed",
                f"action={action_label} reason=missing_or_invalid_approval_token",
            )
            raise HTTPException(
                status_code=401,
                detail="Partner PIN unlock required (missing or expired X-Niti-Approval-Token)",
            )

    @app.post("/auth/bootstrap")
    async def auth_bootstrap(request: Request) -> dict[str, str]:
        origin = request.headers.get("origin")
        if not auth.allow_dev_bootstrap:
            raise HTTPException(status_code=403, detail="Dev bootstrap disabled")
        if origin is not None and origin not in origins:
            raise HTTPException(status_code=403, detail="Untrusted origin")
        if origin is None:
            raise HTTPException(status_code=403, detail="Browser Origin required for dev bootstrap")
        return {"session_token": auth.session_token}

    @app.get("/auth/status")
    async def auth_status(request: Request) -> dict[str, object]:
        return auth.status(request.headers.get("x-niti-approval-token"))

    @app.post("/auth/setup-pin")
    async def auth_setup_pin(body: PinRequest) -> dict[str, object]:
        try:
            auth.pin_store.setup_pin(body.pin)
        except FileExistsError as err:
            raise HTTPException(status_code=409, detail=str(err)) from err
        except ValueError as err:
            raise HTTPException(status_code=422, detail=str(err)) from err
        token, expires_at = auth.issue_approval_token()
        ctx.services.audit.append("auth.pin_configured", "actor=partner_pin")
        return {"approval_token": token, "expires_at": expires_at}

    @app.post("/auth/unlock")
    async def auth_unlock(body: PinRequest) -> dict[str, str]:
        try:
            ok = auth.pin_store.verify_pin(body.pin)
        except PermissionError as err:
            ctx.services.audit.append("approval.auth_failed", "reason=rate_limited")
            raise HTTPException(status_code=429, detail=str(err)) from err
        if not ok:
            ctx.services.audit.append("approval.auth_failed", "reason=invalid_pin")
            raise HTTPException(status_code=403, detail="Invalid Partner PIN")
        token, expires_at = auth.issue_approval_token()
        ctx.services.audit.append("auth.unlocked", "actor=partner_pin")
        return {"approval_token": token, "expires_at": expires_at}

    @app.post("/auth/lock")
    async def auth_lock() -> dict[str, bool]:
        auth.lock()
        ctx.services.audit.append("auth.locked", "actor=partner_pin")
        return {"locked": True}

    import os
    from tempfile import TemporaryDirectory

    from niti.voice.stt import WhisperSTT

    model_dir = (
        Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local" / "share"))
        / "Niti"
        / "models"
        / "faster-whisper-small"
    )
    speech = WhisperSTT(model_size=str(model_dir))
    speech_lock = asyncio.Lock()

    @app.post("/voice/transcribe")
    async def transcribe_voice(request: Request) -> dict[str, str]:
        if not (model_dir / "model.bin").is_file():
            raise HTTPException(503, f"Whisper model missing from {model_dir}")

        with TemporaryDirectory() as folder:
            audio_path = Path(folder) / "recording.webm"
            size = 0
            with audio_path.open("wb") as audio:
                async for chunk in request.stream():
                    size += len(chunk)
                    if size > 10 * 1024 * 1024:
                        raise HTTPException(413, "Recording too large")
                    audio.write(chunk)

            if size == 0:
                raise HTTPException(400, "Recording was empty")

            async with speech_lock:
                transcript = await speech.transcribe(audio_path)
            return {"text": transcript.text}

    tally_navigation_lock = asyncio.Lock()
    tally_tasks: dict[str, asyncio.Task[None]] = {}

    async def _queue_tally_approval(req: TallyLedgerRequest) -> dict[str, Any]:
        tool_name = "tally.create_ledger" if req.mode == "xml" else "vision.run_tally_ledger"
        args: dict[str, Any] = {
            "client_id": req.client_id,
            "ledger_name": req.ledger_name,
            "parent_group": req.parent_group,
            "opening_balance": req.opening_balance,
        }
        if req.mode == "xml":
            args["company_name"] = req.company_name
            args["post_to_gateway"] = req.post_to_gateway

        async def _await_and_run() -> None:
            try:
                tool = ctx.registry.get(tool_name)
                call = ToolCall(name=tool_name, arguments=args)
                decision = await ctx.gate.wait_for(call, tool)
                if decision.decision == "reject":
                    return
                final_args = dict(call.arguments)
                if decision.decision == "edit" and decision.args:
                    final_args.update(decision.args)
                ctx.registry.run(tool_name, final_args)
            except Exception:
                logging.getLogger(__name__).exception("Approved Tally action failed")

        task = asyncio.create_task(_await_and_run())
        key = uuid.uuid4().hex[:8]
        tally_tasks[key] = task
        return {
            "queued": True,
            "tool_name": tool_name,
            "message": (
                f"Queued {tool_name} for Partner PIN approval in the Approvals desk "
                f"(ledger={req.ledger_name!r}, balance={req.opening_balance})."
            ),
        }

    @app.post("/tally/ledger-request")
    async def tally_ledger_request(body: TallyLedgerRequest) -> dict[str, Any]:
        from niti.tools.wiring import validate_client_id

        try:
            validate_client_id(body.client_id)
        except ValueError as err:
            raise HTTPException(422, str(err)) from err
        if body.mode not in {"xml", "vision"}:
            raise HTTPException(422, "mode must be 'xml' or 'vision'")
        if body.opening_balance < 0:
            raise HTTPException(422, "opening_balance must be non-negative")
        return await _queue_tally_approval(body)

    @app.post("/tally/open-ledger-form")
    async def open_tally_ledger_form() -> dict[str, Any]:
        """Legacy UI trigger routed safely through the authenticated approval gate."""
        if tally_navigation_lock.locked():
            raise HTTPException(409, "Tally request is already queued.")
        return await _queue_tally_approval(
            TallyLedgerRequest(
                client_id="client_01",
                ledger_name="Sharma Savings Interest",
                parent_group="Indirect Incomes",
                opening_balance=14_200,
                mode="xml",
                post_to_gateway=False,
            )
        )

    @app.get("/clients/{client_id}/tally-xml")
    async def download_tally_xml(client_id: str) -> FileResponse:
        from niti.tools.wiring import validate_client_id

        try:
            validate_client_id(client_id)
        except ValueError as err:
            raise HTTPException(422, str(err)) from err
        assert ctx.services.tally_out_dir is not None
        path = ctx.services.tally_out_dir / f"{client_id}_tally_import.xml"
        if not path.is_file():
            raise HTTPException(404, f"No Tally XML exported for {client_id}")
        return FileResponse(path, filename=path.name, media_type="application/xml")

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
        try:
            if client_id:
                try:
                    folder = ctx.services.client_dir(client_id)
                    docs_root = folder / "docs" if (folder / "docs").is_dir() else folder
                    paths = sorted(p.name for p in docs_root.glob("*.pdf"))
                    instruction += f"\nClient: {client_id}. Folder: {docs_root}. PDFs: {paths}"
                except ValueError:
                    pass
            skills = select_skills(instruction, load_skills(SKILLS_DIR))
            known = ctx.registry.names()
            allowed = sorted({t for s in skills for t in s.allowed_tools if t in known}) or known
            outcome = await run_agent(
                instruction, deps, client_id=client_id, skills=skills, allowed_tools=allowed
            )
        except Exception:
            logging.getLogger(__name__).exception("Job failed")
            message = "Job interrupted. Check the terminal and confirm Ollama has qwen3:4b."
            await buffer(StepEvent(kind="error", step=0, title="Job interrupted", detail=message))
            outcome = AgentOutcome(status="handoff", summary=message, steps_used=0)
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
    async def approvals_resolve(
        item_id: str, body: ResolveRequest, request: Request
    ) -> dict[str, str]:
        _require_approval_token(request, f"resolve:{item_id}")
        if body.decision not in {"approve", "edit", "reject"}:
            raise HTTPException(status_code=422, detail="decision must be approve, edit or reject")
        try:
            item = ctx.gate.resolve(
                item_id,
                body.decision,
                body.args,
                expected_payload_sha256=body.expected_payload_sha256,
            )
        except KeyError as err:
            raise HTTPException(status_code=404, detail=str(err)) from err
        except TimeoutError as err:
            raise HTTPException(status_code=410, detail=str(err)) from err
        except ValueError as err:
            raise HTTPException(status_code=409, detail=str(err)) from err
        ctx.services.audit.append(
            f"approval.{body.decision}",
            f"item={item.id} tool={item.tool_name} sha256={item.payload_sha256[:16]} "
            "actor=partner_pin",
        )
        return {"resolved": item_id}

    @app.get("/clients")
    async def clients() -> dict[str, Any]:
        profiles = (
            [p.model_dump(mode="json") for p in ctx.services.clients.list_clients()]
            if ctx.services.clients is not None
            else []
        )
        return {
            "tracker": [e.model_dump(mode="json") for e in ctx.services.tracker.list_all()],
            "profiles": profiles,
            "outbox": ctx.services.outbox.counts(),
        }

    @app.post("/clients")
    async def create_client(body: CreateClientRequest) -> dict[str, Any]:
        from niti.tools.wiring import validate_client_id

        try:
            cid = validate_client_id(body.client_id.strip())
        except ValueError as err:
            raise HTTPException(422, str(err)) from err
        if ctx.services.clients is None or ctx.services.clients_dir is None:
            raise HTTPException(500, "Client store unavailable")
        try:
            record = ctx.services.clients.create_client(
                cid, body.display_name.strip(), pan=body.pan.strip().upper() if body.pan else None
            )
        except ValueError as err:
            raise HTTPException(409, str(err)) from err
        docs_dir = ctx.services.clients_dir / cid / "docs"
        docs_dir.mkdir(parents=True, exist_ok=True)
        ctx.services.tracker.update(cid, status="Awaiting documents", pending_items=[])
        ctx.services.audit.append("client.create", f"client={cid}")
        return record.model_dump(mode="json")

    @app.post("/clients/{client_id}/documents")
    async def upload_client_document(
        client_id: str,
        request: Request,
        doc_type: str = "form16",
        filename: str = "document.pdf",
    ) -> dict[str, Any]:
        import hashlib

        from niti.tools.pdf import MAX_PDF_BYTES, PdfValidationError, validate_pdf_bytes
        from niti.tools.wiring import validate_client_id

        try:
            cid = validate_client_id(client_id)
        except ValueError as err:
            raise HTTPException(422, str(err)) from err
        if doc_type not in {"form16", "ais", "bank"}:
            raise HTTPException(422, "doc_type must be form16, ais, or bank")
        if ctx.services.clients is None or ctx.services.clients_dir is None:
            raise HTTPException(500, "Client store unavailable")

        chunks: list[bytes] = []
        total = 0
        async for chunk in request.stream():
            total += len(chunk)
            if total > MAX_PDF_BYTES:
                raise HTTPException(413, "PDF exceeds 25 MB limit")
            chunks.append(chunk)
        data = b"".join(chunks)
        try:
            validate_pdf_bytes(data)
        except PdfValidationError as err:
            raise HTTPException(400, str(err)) from err

        digest = hashlib.sha256(data).hexdigest()
        docs_dir = ctx.services.clients_dir / cid / "docs"
        docs_dir.mkdir(parents=True, exist_ok=True)
        safe_name = Path(filename).name
        dest = docs_dir / f"{doc_type}_{digest[:8]}.pdf"
        dest.write_bytes(data)

        record = ctx.services.clients.add_document(
            client_id=cid,
            doc_type=doc_type,
            filename=safe_name,
            sha256=digest,
            stored_path=str(dest),
        )
        # Never persist or log X-Niti-PDF-Password.
        has_pw = bool(request.headers.get("x-niti-pdf-password"))
        ctx.services.audit.append(
            "document.upload",
            f"client={cid} doc_type={doc_type} sha256={digest[:16]} encrypted_hint={has_pw}",
        )
        return record.model_dump(mode="json")

    @app.get("/clients/{client_id}/documents")
    async def list_client_documents(client_id: str) -> list[dict[str, Any]]:
        from niti.tools.wiring import validate_client_id

        try:
            cid = validate_client_id(client_id)
        except ValueError as err:
            raise HTTPException(422, str(err)) from err
        if ctx.services.clients is None:
            return []
        return [d.model_dump(mode="json") for d in ctx.services.clients.list_documents(cid)]

    @app.get("/clients/{client_id}/workbook")
    async def download_client_workbook(client_id: str) -> FileResponse:
        from niti.tools.wiring import validate_client_id

        try:
            cid = validate_client_id(client_id)
        except ValueError as err:
            raise HTTPException(422, str(err)) from err
        path = ctx.services.excel_out_dir / f"{cid}_computation.xlsx"
        if not path.is_file():
            raise HTTPException(404, f"No computation workbook built for {cid}")
        return FileResponse(path, filename=path.name)

    @app.get("/outbox")
    async def outbox() -> dict[str, int]:
        return ctx.services.outbox.counts()

    @app.post("/outbox/flush")
    async def outbox_flush(request: Request) -> dict[str, Any]:
        _require_approval_token(request, "outbox.flush")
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
        hw = await asyncio.to_thread(ctx.hardware)
        choice: ModelChoice = recommend_model(hw, ctx.catalog)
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
            "network_mode": "outbound_permitted" if online else "air_gapped",
            "outbound_permitted": online,
            "outbox_pending": counts["approved"] + counts["draft"],
            "model": ctx.model_name,
        }

    @app.websocket("/ws")
    async def event_stream(websocket: WebSocket) -> None:
        """Stream one job's events live; client sends {"job_id": ...} first."""
        if websocket.headers.get("origin") not in [None, *origins]:
            await websocket.close(code=1008)
            return
        await websocket.accept()
        await websocket.send_json({"kind": "hello"})
        try:
            request = await websocket.receive_json()
            token = request.get("token") or websocket.query_params.get("token")
            if not auth.verify_session(str(token) if token else None):
                await websocket.close(code=1008)
                return
            job_id = str(request.get("job_id", ""))
            if job_id not in jobs:
                await websocket.close(code=1008)
                return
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
        connectivity=passive_connectivity,
        hardware=_real_hardware,
        catalog=__import__("niti.llm.models", fromlist=["load_catalog"]).load_catalog(
            config_dir() / "models.yaml"
        ),
        auth=SessionAuthManager.from_default_path(data_local / "auth.json"),
    )
    app = create_app(ctx)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
    sample_email_task: asyncio.Task[None] | None = None

    async def review_sample_email() -> None:
        name = "outbox.queue_email"
        draft = {
            "to": "sharma@example.invalid",
            "subject": "Please confirm savings interest",
            "body": ("Dear Mr Sharma, please confirm your savings interest for the ITR review."),
        }
        try:
            tool = ctx.registry.get(name)
            call = ToolCall(name=name, arguments=draft)
            decision = await ctx.gate.wait_for(call, tool)

            if decision.decision == "reject":
                return

            args = dict(call.arguments)
            if decision.decision == "edit":
                if not decision.args:
                    logging.getLogger(__name__).warning(
                        "Sample email edit had no arguments; draft was not queued."
                    )
                    return
                args.update(decision.args)

            result = ctx.registry.run(name, args)
            if not result.ok:
                logging.getLogger(__name__).error("Could not queue the approved sample email.")
        except Exception:
            logging.getLogger(__name__).exception("Sample email review failed.")

    @app.post("/sample-run")
    async def sample_run() -> list[StepEvent]:
        client_id = "client_01"
        nonlocal sample_email_task
        folder = services.client_dir(client_id)
        paths = {
            key: str(next(folder.glob(pattern)))
            for key, pattern in [
                ("ais_path", "AIS_*.pdf"),
                ("form16_path", "Form16_*.pdf"),
                ("bank_path", "Bank_*.pdf"),
            ]
        }

        def run(name: str, args: dict[str, Any]) -> Any:
            result = ctx.registry.run(name, args)
            if not result.ok:
                raise HTTPException(500, "Sample step failed: " + name)
            return result.data

        mismatches = run("tax.reconcile", paths)
        workbook = run("excel.build_computation", {"client_id": client_id})
        fields = [row["field"] for row in mismatches]
        run(
            "tracker.update",
            {"client_id": client_id, "status": "Draft for CA review", "pending_items": fields},
        )
        if (
            "savings_interest" in fields
            and classify("outbox.queue_email", ctx.policy) is ActionClass.NEEDS_APPROVAL
            and (sample_email_task is None or sample_email_task.done())
        ):
            sample_email_task = asyncio.create_task(review_sample_email())
        return [
            StepEvent(
                kind="tool_result",
                step=1,
                title=row["field"],
                detail=f"Difference: ₹{row['difference']:,}. {row['likely_reason']}",
                provenance="deterministic_math",
            )
            for row in mismatches
        ] + [
            StepEvent(
                kind="job_done",
                step=2,
                title="Draft workbook ready",
                detail=Path(workbook["workbook_path"]).name,
                provenance="deterministic_math",
            )
        ]

    @app.get("/sample-workbook")
    async def sample_workbook() -> FileResponse:
        path = services.excel_out_dir / "client_01_computation.xlsx"
        if not path.is_file():
            raise HTTPException(404, "Run the sample first")
        return FileResponse(path, filename=path.name)

    dist = root / "apps" / "desktop" / "dist"
    if dist.is_dir():
        app.mount("/", StaticFiles(directory=dist, html=True), name="desktop")
    return app


def _real_hardware() -> HardwareInfo:
    from niti.llm.hardware import detect_hardware

    return detect_hardware()
