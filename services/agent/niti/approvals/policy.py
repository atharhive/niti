"""Action policy engine. Reads config/policy.yaml; never hard-codes rules.

Tool names follow "<module>.<action>" (e.g. outbox.queue_email); rules match
tool and action with `*` wildcards, first match wins, unknown actions fail
safe to needs_approval.
"""

from __future__ import annotations

from enum import StrEnum
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, ConfigDict, Field


class ActionClass(StrEnum):
    AUTO = "auto"
    NEEDS_APPROVAL = "needs_approval"
    FORBIDDEN = "forbidden"


class PolicyRule(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, populate_by_name=True)

    tool: str
    action: str = "*"
    action_class: ActionClass = Field(alias="class")

    def matches(self, tool_name: str) -> bool:
        """Match a full "<module>.<action>" tool name.

        Rule patterns may name the bare action ("compute"), the full call
        ("file.delete"), or wildcards. First match wins in classify().
        """
        module, _, action = tool_name.partition(".")
        action = action or "*"
        tool_ok = _glob(self.tool, module) or _glob(self.tool, tool_name)
        action_ok = _glob(self.action, action) or _glob(self.action, tool_name)
        return tool_ok and action_ok


class Policy(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    default_class: ActionClass = ActionClass.NEEDS_APPROVAL
    rules: list[PolicyRule] = Field(default_factory=list)
    overrides: dict[str, Any] = Field(default_factory=dict)


def _glob(pattern: str, value: str) -> bool:
    if pattern == "*":
        return True
    return value == pattern or value.startswith(pattern.rstrip("*"))


def load_policy(path: Path) -> Policy:
    with path.open(encoding="utf-8") as fh:
        return Policy.model_validate(yaml.safe_load(fh) or {})


def classify(tool_name: str, policy: Policy) -> ActionClass:
    """Classify a "<module>.<action>" tool call against the policy."""
    for rule in policy.rules:
        if rule.matches(tool_name):
            return rule.action_class
    return policy.default_class
