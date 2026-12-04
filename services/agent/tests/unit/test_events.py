"""Event bus: the live feed's data source. Typed events, async fan-out."""

from __future__ import annotations

import pytest

from niti.core.events import EventBus, StepEvent


@pytest.mark.asyncio
async def test_events_reach_all_subscribers_in_order() -> None:
    bus = EventBus()
    seen_a: list[str] = []
    seen_b: list[str] = []

    async def sink_a(event: StepEvent) -> None:
        seen_a.append(event.kind)

    async def sink_b(event: StepEvent) -> None:
        seen_b.append(event.kind)

    bus.subscribe(sink_a)
    bus.subscribe(sink_b)
    await bus.emit(StepEvent(kind="plan", step=0, title="Step plan"))
    await bus.emit(StepEvent(kind="step_started", step=1, title="Find documents"))

    assert seen_a == ["plan", "step_started"]
    assert seen_b == ["plan", "step_started"]


@pytest.mark.asyncio
async def test_slow_sink_does_not_block_others_on_error() -> None:
    bus = EventBus()
    seen: list[str] = []

    async def failing(_event: StepEvent) -> None:
        raise RuntimeError("sink blew up")

    async def healthy(event: StepEvent) -> None:
        seen.append(event.kind)

    bus.subscribe(failing)
    bus.subscribe(healthy)
    await bus.emit(StepEvent(kind="plan", step=0, title="p"))
    assert seen == ["plan"]


def test_step_event_serializes_for_the_websocket() -> None:
    event = StepEvent(kind="tool_call", step=2, title="tax.compute", detail="regime=new")
    restored = StepEvent.model_validate_json(event.model_dump_json())
    assert restored == event
    assert restored.ts == event.ts
