"""Typed vision actions: the strict single-action JSON contract (UI-TARS pattern C).

The VLM emits normalized 0-1000 coordinates; scaling to the real screen is a
pure, tested function. Invalid output raises ActionParseError — the loop
feeds it back to the model instead of crashing.
"""

from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

ActionName = Literal["click", "double_click", "type", "hotkey", "scroll", "wait", "done"]
_KNOWN_ACTIONS = {"click", "double_click", "type", "hotkey", "scroll", "wait", "done"}


class ActionParseError(ValueError):
    """The VLM output is not a valid single action."""


class VisionAction(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    action: ActionName
    target_description: str = Field(min_length=1)
    x: int | None = Field(default=None, ge=0, le=1000)
    y: int | None = Field(default=None, ge=0, le=1000)
    text: str | None = None
    reason: str = Field(min_length=1)

    @model_validator(mode="after")
    def _action_requirements(self) -> VisionAction:
        needs_coords = self.action in {"click", "double_click", "type", "scroll"}
        if needs_coords and (self.x is None or self.y is None):
            raise ValueError(f"{self.action} requires coordinates")
        if self.action in {"type", "hotkey"} and not self.text:
            raise ValueError(f"{self.action} requires text")
        return self


def parse_action(raw: str) -> VisionAction:
    """Strictly parse one action. Junk input -> ActionParseError, never a crash."""
    try:
        data: dict[str, Any] = json.loads(raw)
    except json.JSONDecodeError as err:
        raise ActionParseError(f"model output is not JSON: {raw[:120]!r}") from err
    if not isinstance(data, dict) or data.get("action") not in _KNOWN_ACTIONS:
        got = data.get("action") if isinstance(data, dict) else type(data).__name__
        raise ActionParseError(f"unknown action {got!r}")
    try:
        return VisionAction.model_validate(data)
    except ValueError as err:
        raise ActionParseError(str(err)) from err


def scale_point(x_norm: int, y_norm: int, screen_w: int, screen_h: int) -> tuple[int, int]:
    """Map normalized 0-1000 model coordinates onto the real screen, clamped."""
    x = round(x_norm / 1000 * screen_w)
    y = round(y_norm / 1000 * screen_h)
    return min(max(x, 0), screen_w), min(max(y, 0), screen_h)
