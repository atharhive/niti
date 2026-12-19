"""The vision operator: screenshot -> VLM -> one validated action -> checkpoint.

Everything runs on fakes here (no mss, no pyautogui, no VLM): action parsing,
coordinate scaling, the checkpoint retry machine, the kill switch, the action
budget, and flow-level approval (ADR-0006).
"""

from __future__ import annotations

import base64

import pytest

from niti.audit.chain import AuditLog
from niti.core.events import EventBus, StepEvent
from niti.operators.actions import ActionParseError, parse_action, scale_point
from niti.operators.driver import FakeDriver, FakeScreenSource, KillSwitch
from niti.operators.vision import ScriptedFlow, SubGoal, VisionDeps, run_flow


def b64(png: bytes) -> str:
    return base64.b64encode(png).decode()


class FakeVLM:
    """Scripted responses, one per perceive() call."""

    def __init__(self, responses: list[str]) -> None:
        self.responses = list(responses)
        self.i = 0

    async def perceive(self, screenshot_b64: str, goal: str) -> str:
        assert screenshot_b64  # a screenshot was actually attached
        item = self.responses[self.i]
        self.i += 1
        return item


class RecordingBus(EventBus):
    def __init__(self) -> None:
        super().__init__()
        self.events: list[StepEvent] = []

        async def record(event: StepEvent) -> None:
            self.events.append(event)

        self.subscribe(record)

    def kinds(self) -> list[str]:
        return [e.kind for e in self.events]


class FakeCheckpoint:
    """Scripted pass/fail sequence per sub-goal."""

    def __init__(self, outcomes: list[bool]) -> None:
        self.outcomes = list(outcomes)
        self.i = 0

    def check(self, screen: object) -> bool:
        outcome = self.outcomes[min(self.i, len(self.outcomes) - 1)]
        self.i += 1
        return outcome


CLICK = (
    '{"action":"click","target_description":"Create Ledger button",'
    '"x":512,"y":300,"reason":"open the ledger form"}'
)
TYPE = (
    '{"action":"type","target_description":"Name field",'
    '"x":400,"y":200,"text":"Sharma","reason":"enter the ledger name"}'
)
DONE = '{"action":"done","target_description":"ledger saved","reason":"entry complete"}'


class TestActionParsing:
    def test_valid_click(self) -> None:
        action = parse_action(CLICK)
        assert action.action == "click"
        assert action.x == 512 and action.y == 300
        assert action.reason.startswith("open")

    def test_invalid_json_is_rejected(self) -> None:
        with pytest.raises(ActionParseError):
            parse_action("not json at all")

    def test_unknown_action_name_is_rejected(self) -> None:
        with pytest.raises(ActionParseError, match="unknown action"):
            parse_action('{"action":"teleport","x":1,"y":1,"target_description":"t","reason":"r"}')

    def test_click_requires_coordinates(self) -> None:
        with pytest.raises(ActionParseError, match="coordinates"):
            parse_action('{"action":"click","target_description":"t","reason":"r"}')

    def test_type_requires_text(self) -> None:
        with pytest.raises(ActionParseError, match="text"):
            parse_action('{"action":"type","x":1,"y":1,"target_description":"t","reason":"r"}')

    def test_done_needs_no_coordinates(self) -> None:
        assert parse_action(DONE).action == "done"


class TestCoordinateScaling:
    def test_normalized_1000_space_maps_to_screen(self) -> None:
        assert scale_point(500, 500, screen_w=1920, screen_h=1080) == (960, 540)

    def test_edges(self) -> None:
        assert scale_point(0, 0, 1920, 1080) == (0, 0)
        x, y = scale_point(1000, 1000, 1920, 1080)
        assert x == 1920 and y == 1080

    def test_clamps_out_of_range(self) -> None:
        assert scale_point(1200, -5, 1920, 1080) == (1920, 0)


class TestOperatorLoop:
    def _flow(self) -> ScriptedFlow:
        return ScriptedFlow(
            name="create-ledger",
            subgoals=[
                SubGoal(
                    name="open-create-ledger",
                    instruction="Open Create -> Ledger",
                    checkpoint_id="ledger-form",
                ),
                SubGoal(
                    name="fill-and-save",
                    instruction="Type the name and save",
                    checkpoint_id="ledger-list",
                ),
            ],
        )

    def _deps(self, vlm, driver, checkpoints, tmp_path, **kw) -> VisionDeps:
        return VisionDeps(
            vlm=vlm,
            screen=FakeScreenSource([b"screen-%d" % i for i in range(200)]),
            driver=driver,
            checkpoints=checkpoints,
            bus=RecordingBus(),
            audit=AuditLog(tmp_path / "audit.jsonl"),
            **kw,
        )

    async def test_happy_flow_executes_and_passes_checkpoints(self, tmp_path) -> None:
        # the checkpoint after each ACTION is the sub-goal terminator; the
        # model's own "done" is belt-and-braces, not the trigger
        vlm = FakeVLM([CLICK, TYPE])
        driver = FakeDriver()
        checkpoints = {"ledger-form": FakeCheckpoint([True]), "ledger-list": FakeCheckpoint([True])}
        deps = self._deps(vlm, driver, checkpoints, tmp_path)
        result = await run_flow(deps, self._flow(), approved=True)
        assert result.status == "done"
        assert result.actions_taken == 2
        assert driver.typed == ["Sharma"]
        # one audited entry per executed action, with screenshot hashes
        entries = deps.audit.entries()
        assert len(entries) == 2
        assert all(len(e.detail) > 30 for e in entries)  # hash-bearing detail

    async def test_checkpoint_failure_retries_then_recovers(self, tmp_path) -> None:
        vlm = FakeVLM([CLICK, DONE, CLICK, DONE, TYPE, DONE])
        driver = FakeDriver()
        checkpoints = {
            "ledger-form": FakeCheckpoint([False, True]),
            "ledger-list": FakeCheckpoint([True]),
        }
        deps = self._deps(vlm, driver, checkpoints, tmp_path)
        result = await run_flow(deps, self._flow(), approved=True)
        assert result.status == "done"

    async def test_checkpoint_fails_twice_then_handoff_after_esc(self, tmp_path) -> None:
        vlm = FakeVLM([CLICK, DONE, CLICK, DONE])
        driver = FakeDriver()
        checkpoints = {
            "ledger-form": FakeCheckpoint([False, False, False]),
            "ledger-list": FakeCheckpoint([True]),
        }
        deps = self._deps(vlm, driver, checkpoints, tmp_path, retries=2)
        result = await run_flow(deps, self._flow(), approved=True)
        assert result.status == "handoff"
        # ESC recovery was attempted before handing off
        assert driver.hotkeys.count("esc") >= 1

    async def test_kill_switch_stops_immediately(self, tmp_path) -> None:
        kill = KillSwitch()

        class DieAfterFirstClick(FakeDriver):
            def click(self, x: int, y: int) -> None:
                super().click(x, y)
                kill.engage()

        vlm = FakeVLM([CLICK, TYPE])
        checkpoints = {"ledger-form": FakeCheckpoint([True]), "ledger-list": FakeCheckpoint([True])}
        deps = self._deps(vlm, DieAfterFirstClick(), checkpoints, tmp_path, kill_switch=kill)
        result = await run_flow(deps, self._flow(), approved=True)
        assert result.status == "user_stopped"
        assert result.actions_taken == 1

    async def test_action_budget_is_enforced(self, tmp_path) -> None:
        single_goal = ScriptedFlow(
            name="grind",
            subgoals=[SubGoal(name="g", instruction="keep going", checkpoint_id="never")],
        )
        vlm = FakeVLM([CLICK] * 20)
        checkpoints = {"never": FakeCheckpoint([False] * 20)}
        deps = self._deps(vlm, FakeDriver(), checkpoints, tmp_path, max_actions=3, retries=50)
        result = await run_flow(deps, single_goal, approved=True)
        assert result.status == "budget_exceeded"
        assert result.actions_taken <= 3

    async def test_unapproved_flow_is_refused_without_actions(self, tmp_path) -> None:
        vlm = FakeVLM([CLICK, TYPE])
        checkpoints = {"ledger-form": FakeCheckpoint([True]), "ledger-list": FakeCheckpoint([True])}
        deps = self._deps(vlm, FakeDriver(), checkpoints, tmp_path)
        result = await run_flow(deps, self._flow(), approved=False)
        assert result.status == "refused"
        assert result.actions_taken == 0
        assert vlm.i == 0  # never even looked at the screen

    async def test_invalid_model_output_does_not_crash_the_loop(self, tmp_path) -> None:
        vlm = FakeVLM(["garbage", CLICK, TYPE])
        checkpoints = {"ledger-form": FakeCheckpoint([True]), "ledger-list": FakeCheckpoint([True])}
        deps = self._deps(vlm, FakeDriver(), checkpoints, tmp_path)
        result = await run_flow(deps, self._flow(), approved=True)
        assert result.status == "done"

    async def test_events_feed_the_overlay(self, tmp_path) -> None:
        vlm = FakeVLM([CLICK, TYPE])
        checkpoints = {"ledger-form": FakeCheckpoint([True]), "ledger-list": FakeCheckpoint([True])}
        deps = self._deps(vlm, FakeDriver(), checkpoints, tmp_path)
        bus = deps.bus
        assert isinstance(bus, RecordingBus)
        await run_flow(deps, self._flow(), approved=True)
        kinds = bus.kinds()
        assert "vision_action" in kinds
        assert "vision_checkpoint" in kinds

    async def test_multi_action_fill_save_completes_without_early_esc_abort(self, tmp_path) -> None:
        from niti.operators.tally_flow import TallyLedgerPayload, keyboard_ledger_fill_actions

        payload = TallyLedgerPayload(
            client_id="client_01",
            ledger_name="Sharma",
            parent_group="Sundry Debtors",
            opening_balance=14_200,
        )
        steps = [a.model_dump_json() for a in keyboard_ledger_fill_actions(payload)]
        flow = ScriptedFlow(
            name="tally-create-ledger",
            subgoals=[SubGoal(name="fill-save", instruction="Fill and save", checkpoint_id="list")],
        )
        # Only pass checkpoint after the 7th action (save confirm).
        checkpoints = {"list": FakeCheckpoint([False] * 6 + [True])}
        driver = FakeDriver()
        deps = self._deps(FakeVLM(steps), driver, checkpoints, tmp_path, retries=2)
        result = await run_flow(deps, flow, approved=True)
        assert result.status == "done"
        assert result.actions_taken == 7
        assert "Sharma" in driver.typed
        assert "14200" in driver.typed
        assert "esc" not in driver.hotkeys
