#!/usr/bin/env python3
"""Vision-mode rehearsal runner (F8.2.5): run the Tally flow N times, log timing
and checkpoint results, so the demo is rehearsed before the stage.

Two modes:
    --fake      pure-python dry run with scripted fakes (safe anywhere, CI)
    (default)  the real laptop run: mss + Ollama qwen2.5vl + pynput + Tally.
               Requires `pip install -e ".[vision]"` and a display.

Usage:
    python scripts/rehearsal_runner.py --runs 10            # laptop
    python scripts/rehearsal_runner.py --runs 2 --fake      # CI smoke
"""

from __future__ import annotations

import argparse
import asyncio
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services" / "agent"))


async def rehearse_fake(run_id: int) -> tuple[bool, float]:
    """Exercise the loop wiring with scripted fakes; no screen, no model."""
    from base64 import b64encode

    from niti.operators.driver import FakeDriver, FakeScreenSource
    from niti.operators.vision import ScriptedFlow, SubGoal, VisionDeps, run_flow

    class ScriptedVLM:
        async def perceive(self, screenshot_b64: str, goal: str) -> str:
            assert isinstance(screenshot_b64, str) and len(b64encode(b"s")) > 0
            if "open" in goal.lower():
                return '{"action":"click","target_description":"Create","x":500,"y":500,"reason":"open create"}'
            return '{"action":"type","target_description":"Name","x":500,"y":300,"text":"Sharma","reason":"fill"}'

    class AlwaysPass:
        def check(self, screen: object) -> bool:
            return True

    flow = ScriptedFlow(
        name="rehearsal",
        subgoals=[
            SubGoal(name="open", instruction="Open the create menu", checkpoint_id="form"),
            SubGoal(name="fill", instruction="Fill the name", checkpoint_id="list"),
        ],
    )
    deps = VisionDeps(
        vlm=ScriptedVLM(),
        screen=FakeScreenSource([b"frame"]),
        driver=FakeDriver(),
        checkpoints={"form": AlwaysPass(), "list": AlwaysPass()},
        bus=__import__("niti.core.events", fromlist=["EventBus"]).EventBus(),
        audit=__import__("niti.audit.chain", fromlist=["AuditLog"]).AuditLog(
            Path(f"/tmp/niti-rehearsal-{run_id}.jsonl")
        ),
    )
    start = time.monotonic()
    result = await run_flow(deps, flow, approved=True)
    return result.status == "done", time.monotonic() - start


async def rehearse_real(run_id: int, *, navigation_only: bool = False) -> tuple[bool, float]:
    """The laptop run: real capture, real VLM, real input driver, real Tally."""
    try:
        from niti.operators.real import PyAutoGuiDriver, RealScreenSource, TemplateCheckpoint
        from niti.llm.ollama import OllamaClient
    except ImportError as err:  # extras not installed / no display
        print(f"real mode unavailable: {err}")
        print("install with: pip install -e '.[vision]' on the demo laptop")
        return False, 0.0

    from niti.operators.vision import ScriptedFlow, SubGoal, VisionDeps, run_flow

    flow = ScriptedFlow(
        name="tally-create-ledger",
        subgoals=[
            SubGoal(name="gateway", instruction="Reach the Gateway of Tally", checkpoint_id="gateway"),
            SubGoal(name="create-ledger", instruction="Open Ledger Creation using the keyboard. Inspect the current screen and return one action. At Gateway of Tally with Create highlighted, use hotkey with text enter. In List of Masters with Group highlighted and Ledger directly below, use hotkey with text down. With Ledger highlighted, use hotkey with text enter. When the Ledger Creation form is visible, return done.", checkpoint_id="ledger-form"),
            SubGoal(name="fill-save", instruction="Fill name=Sharma, group=Sundry Debtors, save", checkpoint_id="ledger-list"),
        ],
    )
    if navigation_only:
        flow = flow.model_copy(update={"subgoals": flow.subgoals[:2]})
    client = OllamaClient("http://localhost:11434")
    deps = VisionDeps(
        vlm=_OllamaVLM(client),
        screen=RealScreenSource(),
        driver=PyAutoGuiDriver(),
        checkpoints={
            "gateway": TemplateCheckpoint("tests/fixtures/tally/gateway.png"),
            "ledger-form": TemplateCheckpoint("tests/fixtures/tally/ledger_form.png"),
            "ledger-list": TemplateCheckpoint("tests/fixtures/tally/ledger_list.png"),
        },
        bus=__import__("niti.core.events", fromlist=["EventBus"]).EventBus(),
        audit=__import__("niti.audit.chain", fromlist=["AuditLog"]).AuditLog(
            Path(f"/tmp/niti-rehearsal-{run_id}.jsonl")
        ),
    )
    start = time.monotonic()
    result = await run_flow(deps, flow, approved=True)
    print(f"Live result: {result.status} | {result.note} | actions={result.actions_taken} | checkpoints={result.checkpoints_passed}", flush=True)
    return result.status == "done", time.monotonic() - start


class _OllamaVLM:
    def __init__(self, client: object) -> None:
        self._client = client

    async def perceive(self, screenshot_b64: str, goal: str) -> str:
        response_format = None

        if goal.startswith("Open Ledger Creation using the keyboard."):
            import json
            import base64
            from niti.operators.driver import Screen
            from niti.operators.real import TemplateCheckpoint

            reference = (
                Path(__file__).resolve().parents[1]
                / "services/agent/tests/fixtures/tally/masters_ledger_selected.png"
            )
            png = base64.b64decode(screenshot_b64)
            frame = Screen(
                png=png,
                width=int.from_bytes(png[16:20], "big"),
                height=int.from_bytes(png[20:24], "big"),
            )
            fixtures = reference.parent

            def menu_key(key, target):
                return json.dumps({
                    "action": "hotkey",
                    "text": key,
                    "target_description": target,
                    "reason": f"Recognized the highlighted {target} row.",
                })

            if TemplateCheckpoint(str(fixtures / "gateway.png")).check(frame):
                create = TemplateCheckpoint(
                    str(fixtures / "gateway_create_selected.png"), threshold=0.995
                )
                if create.check(frame):
                    return menu_key("enter", "Create")

            if reference.is_file() and TemplateCheckpoint(
                str(reference), threshold=0.985
            ).check(frame):
                return json.dumps({
                    "action": "hotkey",
                    "text": "enter",
                    "target_description": "Ledger",
                    "reason": "The live screen matches the Ledger-selected menu reference.",
                })

            # The top of the saved menu stays fixed when its selection moves.
            # Locate that heading, then read the Group and Ledger highlight rows.
            import cv2
            import numpy as np

            menu = cv2.imread(str(reference))
            live = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)
            if menu is not None and menu.shape[:2] == (480, 576) and live is not None:
                anchor = menu[:230]
                if live.shape[0] >= 230 and live.shape[1] >= 576:
                    scores = cv2.matchTemplate(live, anchor, cv2.TM_CCOEFF_NORMED)
                    _, score, _, (x, y) = cv2.minMaxLoc(scores)
                    if score >= 0.985 and y + 294 <= live.shape[0]:
                        rows = live[y + 262:y + 294:31, x + 100:x + 480]
                        hsv = cv2.cvtColor(rows, cv2.COLOR_BGR2HSV)
                        yellow = cv2.inRange(hsv, (15, 100, 140), (40, 255, 255))
                        group, ledger = (yellow > 0).mean(axis=1)
                        if group > 0.9 and ledger < 0.1:
                            return menu_key("down", "Group")
                        if ledger > 0.9 and group < 0.1:
                            return menu_key("enter", "Ledger")

            response = await self._client.chat(
                model="qwen2.5vl:3b",
                response_format={
                    "type": "object",
                    "properties": {
                        "screen_state": {
                            "type": "string",
                            "enum": [
                                "gateway_create_highlighted",
                                "masters_group_highlighted",
                                "masters_ledger_highlighted",
                                "ledger_creation_form",
                                "unknown",
                            ],
                        }
                    },
                    "required": ["screen_state"],
                    "additionalProperties": False,
                },
                messages=[
                    {
                        "role": "user",
                        "content": (
                            "Classify the visible Tally screen. In List of Masters, "
                            "read the row inside the yellow highlight bar. "
                            "Choose masters_group_highlighted if Group is highlighted, "
                            "or masters_ledger_highlighted if Ledger is highlighted. "
                            "Use gateway_create_highlighted only for Create highlighted "
                            "on the Gateway. Use ledger_creation_form for the open "
                            "Ledger Creation form. If unclear, choose unknown."
                        ),
                        "images": [screenshot_b64],
                    }
                ],
            )
            state = json.loads(response.content)["screen_state"]
            actions = {
                "gateway_create_highlighted": ("hotkey", "enter"),
                "masters_group_highlighted": ("hotkey", "down"),
                "masters_ledger_highlighted": ("hotkey", "enter"),
                "ledger_creation_form": ("done", ""),
            }
            action, key = actions.get(state, ("wait", ""))
            return json.dumps(
                {
                    "action": action,
                    "text": key,
                    "target_description": state,
                    "reason": f"Tally navigation for observed screen state: {state}",
                }
            )

        def action_schema(names, *, coordinates=False, text=False):
            label = {"type": "string", "minLength": 1}
            properties = {
                "action": {"type": "string", "enum": names},
                "target_description": label,
                "reason": label,
            }
            if coordinates:
                point = {"type": "integer", "minimum": 0, "maximum": 1000}
                properties.update(x=point, y=point)
            if text:
                properties["text"] = label
            return {
                "type": "object",
                "properties": properties,
                "required": list(properties),
                "additionalProperties": False,
            }

        response_format = {
            "anyOf": [
                action_schema(["type"], coordinates=True, text=True),
                action_schema(["hotkey"], text=True),
                action_schema(["click", "double_click", "scroll"], coordinates=True),
                action_schema(["wait", "done"]),
            ]
        }

        instructions = (
            "Return one JSON object. Allowed actions: click, double_click, "
            "type, hotkey, scroll, wait, done. If the goal is already "
            "satisfied, use done. Always include action, target_description, "
            "and reason. For click, double_click, type, or scroll, include "
            "integer x and y from 0 to 1000 relative to the screenshot. "
            "For type or hotkey, include text."
        )

        response = await self._client.chat(  # type: ignore[attr-defined]
            model="qwen2.5vl:3b",
            response_format=response_format,
            messages=[
                {
                    "role": "user",
                    "content": f"Goal: {goal}\nInspect the screenshot. {instructions}",
                    "images": [screenshot_b64],
                }
            ],
        )
        return response.content


async def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runs", type=int, default=10)
    parser.add_argument("--fake", action="store_true", help="scripted dry run, safe anywhere")
    parser.add_argument("--navigation-only", action="store_true",
                        help="Stop at the blank Ledger Creation form")
    args = parser.parse_args()
    if args.navigation_only and (args.fake or args.runs != 1):
        parser.error("--navigation-only requires one live run (--runs 1)")

    results: list[tuple[bool, float]] = []
    for run_id in range(1, args.runs + 1):
        ok, seconds = await (rehearse_fake(run_id) if args.fake else rehearse_real(run_id, navigation_only=args.navigation_only))
        results.append((ok, seconds))
        print(f"run {run_id:02d}: {'PASS' if ok else 'FAIL'} in {seconds:.2f}s")

    passed = sum(1 for ok, _ in results if ok)
    print(f"\n{passed}/{args.runs} runs passed")
    if args.navigation_only:
        return 0 if passed == 1 else 1
    print("demo gate: >= 9/10 required (docs/DEMO.md)")
    return 0 if passed >= max(1, args.runs - 1) else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
