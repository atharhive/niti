"""Tool registry: typed specs the model sees, honest execution the agent gets.

The model only receives the tools relevant to the current task; handlers are
plain functions returning JSON-able data. Errors are captured, never raised
through the loop (the loop retries with backoff — F2).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from niti.llm.ollama import ToolSpec

ToolHandler = Callable[[dict[str, Any]], Any]


@dataclass
class Tool:
    name: str
    description: str
    parameters: dict[str, Any]
    handler: ToolHandler


@dataclass(frozen=True)
class ToolResult:
    ok: bool
    data: Any = None
    error: str | None = None


class ToolRegistry:
    def __init__(self) -> None:
        self._tools: dict[str, Tool] = {}

    def register(self, tool: Tool) -> None:
        if tool.name in self._tools:
            raise ValueError(f"tool {tool.name!r} is already registered")
        self._tools[tool.name] = tool

    def get(self, name: str) -> Tool:
        if name not in self._tools:
            raise KeyError(f"unknown tool {name!r}")
        return self._tools[name]

    def names(self) -> list[str]:
        return sorted(self._tools)

    def specs_for(self, names: list[str]) -> list[ToolSpec]:
        """Tool specs for the model, in the requested order."""
        missing = [n for n in names if n not in self._tools]
        if missing:
            raise KeyError(f"unknown tools: {missing}")
        return [
            ToolSpec(name=t.name, description=t.description, parameters=t.parameters)
            for t in (self._tools[n] for n in names)
        ]

    def run(self, name: str, args: dict[str, Any]) -> ToolResult:
        """Execute a handler; exceptions become failed results."""
        tool = self.get(name)
        try:
            return ToolResult(ok=True, data=tool.handler(args))
        except Exception as err:
            return ToolResult(ok=False, error=f"{type(err).__name__}: {err}")
