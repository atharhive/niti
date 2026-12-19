"""The vision operator loop: scripted sub-goals, one validated action per screenshot.

Design credits and deviations are recorded in docs/research/ui-tars-desktop.md:
- ONE action per screenshot (never multi-action steps),
- invalid model output is fed back, never fatal,
- checkpoint after every sub-goal, retry -> Esc recovery -> hand off,
- the whole flow is approved ONCE up front (ADR-0006); no unapproved run starts,
- every action lands in the audit chain with before/after screenshot hashes.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Literal, Protocol

from pydantic import BaseModel, ConfigDict, Field

from niti.audit.chain import AuditLog
from niti.core.events import EventBus, StepEvent
from niti.operators.actions import ActionParseError, VisionAction, parse_action, scale_point
from niti.operators.driver import FakeDriver, KillSwitch, Screen, ScreenSource


class VLM(Protocol):
    async def perceive(self, screenshot_b64: str, goal: str) -> str: ...


class Checkpoint(Protocol):
    def check(self, screen: Screen) -> bool: ...


class SubGoal(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str
    instruction: str
    checkpoint_id: str


class ScriptedFlow(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str
    subgoals: list[SubGoal] = Field(min_length=1)


class VisionRunResult(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    status: Literal["done", "handoff", "user_stopped", "budget_exceeded", "refused"]
    actions_taken: int
    checkpoints_passed: int = 0
    note: str = ""


@dataclass
class VisionDeps:
    vlm: VLM
    screen: ScreenSource
    driver: FakeDriver  # InputDriver protocol; FakeDriver for tests, PyAutoGuiDriver on the laptop
    checkpoints: dict[str, Checkpoint]
    bus: EventBus
    audit: AuditLog
    kill_switch: KillSwitch = field(default_factory=KillSwitch)
    max_actions: int = 40
    retries: int = 2
    per_subgoal_max_actions: int = 10


async def _emit(bus: EventBus, kind: str, title: str, detail: str) -> None:
    await bus.emit(StepEvent(kind=kind, step=0, title=title, detail=detail))


def _execute(driver: FakeDriver, action: VisionAction, x: int, y: int) -> None:
    if action.action == "click":
        driver.click(x, y)
    elif action.action == "double_click":
        driver.double_click(x, y)
    elif action.action == "type":
        driver.type_text(str(action.text))
    elif action.action == "hotkey":
        driver.hotkey(str(action.text))
    elif action.action == "scroll":
        driver.scroll(int(y))
    # wait / done: nothing to execute


async def run_flow(deps: VisionDeps, flow: ScriptedFlow, *, approved: bool) -> VisionRunResult:
    """Drive one scripted flow. The CA approves the whole flow once (ADR-0006)."""
    if not approved:
        return VisionRunResult(status="refused", actions_taken=0, note="flow not approved")

    import base64

    actions_taken = 0
    checkpoints_passed = 0

    for subgoal in flow.subgoals:
        checkpoint = deps.checkpoints.get(subgoal.checkpoint_id)
        attempts = 0
        subgoal_actions = 0

        while True:
            if deps.kill_switch.is_set():
                return VisionRunResult(status="user_stopped", actions_taken=actions_taken)
            if actions_taken >= deps.max_actions:
                return VisionRunResult(
                    status="budget_exceeded",
                    actions_taken=actions_taken,
                    note="vision action budget reached",
                )

            before = await deps.screen.capture()
            if subgoal.name == "gateway" and checkpoint is not None and checkpoint.check(before):
                checkpoints_passed += 1
                await _emit(deps.bus, "vision_checkpoint", subgoal.name, "Gateway already visible")
                break
            if flow.name == "tally-create-ledger" and subgoal.name == "gateway":
                return VisionRunResult(
                    status="handoff",
                    actions_taken=actions_taken,
                    checkpoints_passed=checkpoints_passed,
                    note="Tally rehearsal must start at the visible Gateway",
                )
            raw = await deps.vlm.perceive(
                base64.b64encode(before.png).decode(), subgoal.instruction
            )

            try:
                action = parse_action(raw)
            except ActionParseError as err:
                attempts += 1
                await _emit(deps.bus, "vision_repair", subgoal.name, f"invalid action: {err}")
                if attempts > deps.retries:
                    return VisionRunResult(
                        status="handoff",
                        actions_taken=actions_taken,
                        note=f"model kept emitting invalid actions at {subgoal.name}",
                    )
                continue

            if action.action == "done":
                after = await deps.screen.capture()
                if checkpoint is not None and checkpoint.check(after):
                    checkpoints_passed += 1
                    await _emit(deps.bus, "vision_checkpoint", subgoal.name, "checkpoint pass")
                    break
                attempts += 1
                if attempts > deps.retries:
                    return VisionRunResult(
                        status="handoff",
                        actions_taken=actions_taken,
                        note=f"checkpoint failed at {subgoal.name}",
                    )
                continue

            x_norm, y_norm = action.x or 0, action.y or 0
            x, y = scale_point(x_norm, y_norm, before.width, before.height)
            actions_taken += 1
            subgoal_actions += 1
            await _emit(
                deps.bus,
                "vision_action",
                subgoal.name,
                json.dumps(
                    {
                        "action": action.action,
                        "x": x,
                        "y": y,
                        "target_description": action.target_description,
                        "reason": action.reason,
                        "step": actions_taken,
                    }
                ),
            )
            _execute(deps.driver, action, x, y)
            after = await deps.screen.capture()
            deps.audit.append(
                f"vision.{action.action}",
                (
                    f"before={before.sha256[:12]} after={after.sha256[:12]} "
                    f"target={action.target_description}"
                ),
            )

            if checkpoint is not None and checkpoint.check(after):
                checkpoints_passed += 1
                await _emit(deps.bus, "vision_checkpoint", subgoal.name, "checkpoint pass")
                break

            if subgoal.name == "fill-save" and subgoal_actions < deps.per_subgoal_max_actions:
                # Multi-field forms require several sequential keystrokes before
                # reaching the final ledger_list checkpoint.
                continue

            attempts += 1
            if attempts > deps.retries:
                deps.driver.hotkey("esc")  # back to a known screen, then hand off
                await _emit(
                    deps.bus, "vision_checkpoint", subgoal.name, "checkpoint failed; Esc recovery"
                )
                return VisionRunResult(
                    status="handoff",
                    actions_taken=actions_taken,
                    note=f"checkpoint failed at {subgoal.name} after retries",
                )

    return VisionRunResult(
        status="done", actions_taken=actions_taken, checkpoints_passed=checkpoints_passed
    )
