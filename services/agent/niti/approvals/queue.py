"""The async approval gate: the CA's decision arrives while the agent waits.

submit() registers a pending item and notifies the UI (via a callback);
wait_for() parks the agent loop until resolve() delivers the decision.
"""

from __future__ import annotations

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from typing import Literal

from pydantic import BaseModel, ConfigDict

from niti.core.loop import ApprovalDecision
from niti.llm.ollama import ToolCall
from niti.tools.registry import Tool

OnSubmit = Callable[["PendingApproval"], Awaitable[None]]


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


class _GateState:
    def __init__(self) -> None:
        self.event = asyncio.Event()
        self.decision: ApprovalDecision | None = None


class AsyncApprovalGate:
    """Bridges the agent loop and the human at the approval queue UI."""

    def __init__(self, on_submit: OnSubmit | None = None) -> None:
        self._items: dict[str, tuple[PendingApproval, _GateState]] = {}
        self._on_submit = on_submit

    def pending(self) -> list[PendingApproval]:
        return [item for item, _state in self._items.values()]

    async def wait_for(self, call: ToolCall, tool: Tool) -> ApprovalDecision:
        item = PendingApproval(
            id=uuid.uuid4().hex[:8],
            tool_name=call.name,
            description=tool.description,
            arguments=call.arguments,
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
        self, item_id: str, decision: str, args: dict[str, object] | None = None
    ) -> PendingApproval:
        entry = self._items.get(item_id)
        if entry is None:
            raise KeyError(f"no pending approval {item_id!r}")
        item, state = entry
        state.decision = ApprovalDecision(decision=_to_decision(decision), args=args)
        state.event.set()
        return item
