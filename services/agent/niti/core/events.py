"""The event bus: every agent step becomes a typed event for the live feed.

Sinks are async; a failing sink is logged and skipped — the feed must never
take the agent down. Events serialize as JSON for the WebSocket bridge.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

logger = logging.getLogger(__name__)

EventSink = Callable[["StepEvent"], Awaitable[None]]

Provenance = Literal[
    "deterministic_math",
    "deterministic_tool",
    "ai_summary_grounded",
    "ai_summary_unverified",
    "system",
]

# The vocabulary the feed renders with icons and timings.
EVENT_KINDS = (
    "plan",
    "step_started",
    "tool_call",
    "tool_result",
    "step_done",
    "approval_required",
    "reflected",
    "job_done",
    "error",
)


class StepEvent(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    kind: str
    step: int = Field(ge=0)
    title: str
    detail: str | None = None
    ts: datetime = Field(default_factory=lambda: datetime.now(UTC))
    provenance: Provenance | None = None
    ungrounded_figures: list[str] = Field(default_factory=list)


class EventBus:
    """Fan-out to subscribers; emit never raises."""

    def __init__(self) -> None:
        self._sinks: list[EventSink] = []

    def subscribe(self, sink: EventSink) -> None:
        self._sinks.append(sink)

    async def emit(self, event: StepEvent) -> None:
        for sink in self._sinks:
            try:
                await sink(event)
            except Exception:
                logger.exception("event sink failed for %s", event.kind)
