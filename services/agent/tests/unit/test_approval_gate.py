"""AsyncApprovalGate: agent parks, human decides, loop continues."""

from __future__ import annotations

import asyncio

import pytest

from niti.approvals.queue import AsyncApprovalGate
from niti.llm.ollama import ToolCall
from niti.tools.registry import Tool


def _queue_tool() -> Tool:
    return Tool(
        name="outbox.queue_email",
        description="Queue an email draft for CA approval",
        parameters={},
        handler=lambda a: {},
    )


async def test_wait_for_parks_until_resolved() -> None:
    gate = AsyncApprovalGate()
    task = asyncio.create_task(
        gate.wait_for(ToolCall(name="outbox.queue_email", arguments={"to": "x"}), _queue_tool())
    )
    await asyncio.sleep(0)  # let the waiter register itself
    item = gate.pending()[0]
    assert item.tool_name == "outbox.queue_email"
    assert item.arguments == {"to": "x"}

    returned = gate.resolve(item.id, "approve")
    assert returned.id == item.id
    decision = await asyncio.wait_for(task, timeout=1)
    assert decision.decision == "approve"


async def test_reject_and_edit_carry_through() -> None:
    gate = AsyncApprovalGate()
    task = asyncio.create_task(
        gate.wait_for(ToolCall(name="outbox.queue_email", arguments={}), _queue_tool())
    )
    await asyncio.sleep(0)
    gate.resolve(gate.pending()[0].id, "edit", args={"to": "edited@example.test"})
    decision = await asyncio.wait_for(task, timeout=1)
    assert decision.decision == "edit"
    assert decision.args == {"to": "edited@example.test"}

    task2 = asyncio.create_task(
        gate.wait_for(ToolCall(name="outbox.queue_email", arguments={}), _queue_tool())
    )
    await asyncio.sleep(0)
    gate.resolve(gate.pending()[0].id, "reject")
    decision2 = await asyncio.wait_for(task2, timeout=1)
    assert decision2.decision == "reject"


async def test_resolved_items_leave_the_pending_list() -> None:
    gate = AsyncApprovalGate()
    task = asyncio.create_task(
        gate.wait_for(ToolCall(name="outbox.queue_email", arguments={}), _queue_tool())
    )
    await asyncio.sleep(0)
    gate.resolve(gate.pending()[0].id, "approve")
    await asyncio.wait_for(task, timeout=1)
    assert gate.pending() == []


async def test_unknown_resolution_raises() -> None:
    gate = AsyncApprovalGate()
    with pytest.raises(KeyError):
        gate.resolve("nope", "approve")


async def test_on_submit_callback_notifies_the_ui() -> None:
    seen: list[str] = []

    async def notify(item) -> None:
        seen.append(item.tool_name)

    gate = AsyncApprovalGate(on_submit=notify)
    task = asyncio.create_task(
        gate.wait_for(ToolCall(name="outbox.queue_email", arguments={}), _queue_tool())
    )
    await asyncio.sleep(0)
    assert seen == ["outbox.queue_email"]
    gate.resolve(gate.pending()[0].id, "approve")
    await asyncio.wait_for(task, timeout=1)
