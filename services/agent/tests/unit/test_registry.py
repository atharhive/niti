"""Tool registry: typed specs for the model, honest execution for the agent."""

from __future__ import annotations

import pytest

from niti.tools.registry import Tool, ToolRegistry


def _echo(args: dict[str, object]) -> object:
    return {"echo": args.get("text")}


class TestRegistration:
    def test_register_and_get(self) -> None:
        reg = ToolRegistry()
        reg.register(
            Tool(
                name="pdf.extract",
                description="Extract PDF text",
                parameters={"type": "object"},
                handler=_echo,
            )
        )
        assert reg.get("pdf.extract").description == "Extract PDF text"

    def test_unknown_tool_raises(self) -> None:
        reg = ToolRegistry()
        with pytest.raises(KeyError):
            reg.get("nope")

    def test_duplicate_registration_raises(self) -> None:
        reg = ToolRegistry()
        reg.register(Tool(name="a", description="x", parameters={}, handler=_echo))
        with pytest.raises(ValueError):
            reg.register(Tool(name="a", description="y", parameters={}, handler=_echo))


class TestSpecsForTheModel:
    def test_specs_expose_only_named_tools(self) -> None:
        reg = ToolRegistry()
        reg.register(
            Tool(
                name="tax.compute",
                description="Compute",
                parameters={"type": "object"},
                handler=_echo,
            )
        )
        reg.register(
            Tool(
                name="outbox.queue_email",
                description="Queue",
                parameters={"type": "object"},
                handler=_echo,
            )
        )
        specs = reg.specs_for(["tax.compute"])
        assert [s.name for s in specs] == ["tax.compute"]

    def test_specs_for_missing_tools_raises(self) -> None:
        reg = ToolRegistry()
        with pytest.raises(KeyError):
            reg.specs_for(["ghost"])


class TestExecution:
    def test_run_returns_jsonable_result(self) -> None:
        reg = ToolRegistry()
        reg.register(Tool(name="echo", description="d", parameters={}, handler=_echo))
        result = reg.run("echo", {"text": "hello"})
        assert result.ok is True
        assert result.data == {"echo": "hello"}

    def test_handler_errors_are_captured_not_raised(self) -> None:
        def boom(_args: dict[str, object]) -> object:
            raise ValueError("kaput")

        reg = ToolRegistry()
        reg.register(Tool(name="boom", description="d", parameters={}, handler=boom))
        result = reg.run("boom", {})
        assert result.ok is False
        assert "kaput" in (result.error or "")
