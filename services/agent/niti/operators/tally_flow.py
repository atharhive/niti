"""Complete keyboard-first TallyPrime ledger fill-and-save flow (ADR-0006/0008).

Replaces the old ``--navigation-only`` stub that stopped on a blank form.
Values come exclusively from validated tool outputs (ADR-0004). Zero heavy
imports here so CI runs cleanly without ``[vision]`` extras (ADR-0002).
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from niti.operators.actions import VisionAction
from niti.operators.vision import ScriptedFlow, SubGoal


class TallyLedgerPayload(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    client_id: str = Field(min_length=1)
    ledger_name: str = Field(min_length=1, max_length=120)
    parent_group: str = Field(default="Sundry Debtors", min_length=1, max_length=120)
    opening_balance: int = Field(ge=0)


def build_tally_ledger_flow(payload: TallyLedgerPayload) -> ScriptedFlow:
    """Build the full scripted TallyPrime flow: gateway -> open -> fill -> save."""
    return ScriptedFlow(
        name="tally-create-ledger",
        subgoals=[
            SubGoal(
                name="gateway",
                instruction="Reach the Gateway of Tally",
                checkpoint_id="gateway",
            ),
            SubGoal(
                name="create-ledger",
                instruction=(
                    "Open Ledger Creation using the keyboard. Inspect the current screen "
                    "and return one action. At Gateway of Tally with Create highlighted, "
                    "use hotkey with text enter. In List of Masters with Group highlighted "
                    "and Ledger directly below, use hotkey with text down. With Ledger "
                    "highlighted, use hotkey with text enter. When the Ledger Creation form "
                    "is visible, return done."
                ),
                checkpoint_id="ledger-form",
            ),
            SubGoal(
                name="fill-save",
                instruction=(
                    f"Fill ledger name={payload.ledger_name}, "
                    f"group={payload.parent_group}, "
                    f"opening_balance={payload.opening_balance}, "
                    "save with Ctrl+A / Y, and verify the Ledger appears in the list."
                ),
                checkpoint_id="ledger-list",
            ),
        ],
    )


def keyboard_ledger_fill_actions(payload: TallyLedgerPayload) -> list[VisionAction]:
    """Ordered single-action sequence that fills and saves the Tally ledger form."""
    return [
        VisionAction(
            action="type",
            target_description="Ledger Name field",
            x=420,
            y=220,
            text=payload.ledger_name,
            reason="Enter verified ledger name",
        ),
        VisionAction(
            action="hotkey",
            target_description="Advance to Under (Group) field",
            text="enter",
            reason="Move focus to group selector",
        ),
        VisionAction(
            action="type",
            target_description="Under (Group) field",
            x=420,
            y=260,
            text=payload.parent_group,
            reason="Select verified Tally group",
        ),
        VisionAction(
            action="hotkey",
            target_description="Advance to Opening Balance field",
            text="enter",
            reason="Move focus to opening balance",
        ),
        VisionAction(
            action="type",
            target_description="Opening Balance field",
            x=420,
            y=640,
            text=str(payload.opening_balance),
            reason="Enter deterministic rupee balance (ADR-0004)",
        ),
        VisionAction(
            action="hotkey",
            target_description="Accept and save Ledger form",
            text="ctrl+a",
            reason="Save completed ledger in TallyPrime",
        ),
        VisionAction(
            action="hotkey",
            target_description="Confirm Accept? Yes prompt",
            text="y",
            reason="Confirm ledger creation",
        ),
    ]
