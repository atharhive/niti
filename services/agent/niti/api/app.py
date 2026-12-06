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
        allow_headers=["Content-Type"],
    )

    @app.middleware("http")
    async def check_origin(request: Request, call_next: RequestResponseEndpoint) -> Response:
        origin = request.headers.get("origin")
        if origin is not None and origin not in origins:
            return JSONResponse({"detail": "Untrusted browser origin"}, status_code=403)
        return await call_next(request)
    import os
    from tempfile import TemporaryDirectory

    from niti.voice.stt import WhisperSTT

    model_dir = (
        Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local" / "share"))
        / "Niti" / "models" / "faster-whisper-small"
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
    import sys

    tally_navigation_lock = asyncio.Lock()

    @app.post("/tally/open-ledger-form")
    async def open_tally_ledger_form() -> dict[str, str]:
        if tally_navigation_lock.locked():
            raise HTTPException(409, "Tally navigation is already running.")

        agent_dir = Path(__file__).resolve().parents[2]
        runner = agent_dir.parents[1] / "scripts" / "rehearsal_runner.py"

        async with tally_navigation_lock:
            await asyncio.sleep(5)
            process = await asyncio.create_subprocess_exec(
                sys.executable,
                "-u",
                str(runner),
                "--runs", "1",
                "--navigation-only",
                cwd=str(agent_dir),
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.STDOUT,
            )
            try:
                output, _ = await asyncio.wait_for(process.communicate(), timeout=300)
            except TimeoutError as err:
                if process.returncode is None:
                    process.kill()
                await process.wait()
                raise HTTPException(504, "Tally navigation timed out.") from err

            log = output.decode(errors="replace")
            if process.returncode != 0:
                logging.getLogger(__name__).warning("Tally navigation failed\n%s", log)
                detail = next(
                    (line for line in log.splitlines() if line.startswith("Live result:")),
                    "Navigation failed. Check that Tally is at the Gateway "
                    "with Create highlighted.",
                )
                raise HTTPException(409, detail)

            return {"message": "Ledger Creation form reached."}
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
            if client_id and client_id in {
                p.name for p in ctx.services.samples_dir.glob("client_*")
            }:
                folder = ctx.services.client_dir(client_id)
                paths = sorted(p.name for p in folder.glob("*.pdf"))
                instruction += f"\nSample client: {client_id}. Folder: {folder}. PDFs: {paths}"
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
        connectivity=_real_connectivity,
        hardware=_real_hardware,
        catalog=__import__("niti.llm.models", fromlist=["load_catalog"]).load_catalog(
            config_dir() / "models.yaml"
        ),
    )
    app = create_app(ctx)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
    sample_email_task: asyncio.Task[None] | None = None

    async def review_sample_email() -> None:
        name = "outbox.queue_email"
        draft = {
            "to": "sharma@example.invalid",
            "subject": "Please confirm savings interest",
            "body": (
                "Dear Mr Sharma, please confirm your savings interest "
                "for the ITR review."
            ),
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
            )
            for row in mismatches
        ] + [
            StepEvent(
                kind="job_done",
                step=2,
                title="Draft workbook ready",
                detail=Path(workbook["workbook_path"]).name,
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


async def _real_connectivity() -> bool:
    import socket

    try:
        with await asyncio.to_thread(socket.create_connection, ("1.1.1.1", 53), 1.5):
            return True
    except OSError:
        return False


def _real_hardware() -> HardwareInfo:
    from niti.llm.hardware import detect_hardware

    return detect_hardware()
