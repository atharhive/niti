"""The async approval gate: the CA's decision arrives while the agent waits.

submit() registers a pending item (with canonical payload hash + expiry) and
notifies the UI; wait_for() parks the agent loop until resolve() delivers an
authenticated, hash-verified decision.
"""

from __future__ import annotations

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Literal

from pydantic import BaseModel, ConfigDict

from niti.core.loop import ApprovalDecision
from niti.llm.ollama import ToolCall
from niti.security.auth import canonical_payload_sha256
from niti.tools.registry import Tool

OnSubmit = Callable[["PendingApproval"], Awaitable[None]]
_DEFAULT_EXPIRY_MINUTES = 30


def _to_decision(value: str) -> Literal["approve", "edit", "reject"]:
    if value not in ("approve", "edit", "reject"):
        raise ValueError(f"decision must be approve, edit or reject (got {value!r})")
    return value  # type: ignore[return-value]


class PendingApproval(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str
    tool_name: str
    description: str
    arguments: dict[str, object]
    payload_sha256: str = ""
    created_at: str = ""
    expires_at: str | None = None


class _GateState:
    def __init__(self) -> None:
        self.event = asyncio.Event()
        self.decision: ApprovalDecision | None = None


class AsyncApprovalGate:
    """Bridges the agent loop and the human at the approval queue UI."""

    def __init__(
        self,
        on_submit: OnSubmit | None = None,
        expiry_minutes: int = _DEFAULT_EXPIRY_MINUTES,
    ) -> None:
        self._items: dict[str, tuple[PendingApproval, _GateState]] = {}
        self._on_submit = on_submit
        self._expiry_minutes = expiry_minutes

    def pending(self) -> list[PendingApproval]:
        now = datetime.now(UTC)
        active: list[PendingApproval] = []
        for item, _state in list(self._items.values()):
            if item.expires_at and datetime.fromisoformat(item.expires_at) < now:
                continue
            active.append(item)
        return active

    async def wait_for(self, call: ToolCall, tool: Tool) -> ApprovalDecision:
        now = datetime.now(UTC)
        expires = now + timedelta(minutes=self._expiry_minutes)
        item = PendingApproval(
            id=uuid.uuid4().hex[:8],
            tool_name=call.name,
            description=tool.description,
            arguments=call.arguments,
            payload_sha256=canonical_payload_sha256(call.name, call.arguments),
            created_at=now.isoformat(),
            expires_at=expires.isoformat(),
        )
        state = _GateState()
        self._items[item.id] = (item, state)
        if self._on_submit is not None:
            await self._on_submit(item)
        await state.event.wait()
        self._items.pop(item.id, None)
        assert state.decision is not None
        return state.decision

    def resolve(
        self,
        item_id: str,
        decision: str,
        args: dict[str, object] | None = None,
        *,
        expected_payload_sha256: str | None = None,
    ) -> PendingApproval:
        entry = self._items.get(item_id)
        if entry is None:
            raise KeyError(f"no pending approval {item_id!r}")
        item, state = entry
        if item.expires_at and datetime.fromisoformat(item.expires_at) < datetime.now(UTC):
            raise TimeoutError(f"approval {item_id!r} has expired")
        if expected_payload_sha256 and item.payload_sha256 != expected_payload_sha256:
            raise ValueError(f"payload hash mismatch for approval {item_id!r}")
        state.decision = ApprovalDecision(decision=_to_decision(decision), args=args)
        state.event.set()
        return item
