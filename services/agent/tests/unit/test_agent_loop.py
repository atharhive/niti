"""The agent loop (plan -> act -> observe -> reflect) with a scripted fake LLM.

Covered per the brief (F2): happy path, repaired invalid tool call, retried
tool error, exceeded step budget, and an approval pause.
"""

from __future__ import annotations

from pathlib import Path

from niti.approvals.policy import ActionClass, Policy, PolicyRule
from niti.core.events import EventBus, StepEvent
from niti.core.loop import AgentDeps, ApprovalDecision, run_agent
from niti.core.skills import Skill
from niti.llm.ollama import ChatResponse, ToolCall, ToolCallError
from niti.storage.db import MemoryStore, make_engine
from niti.tools.registry import Tool, ToolRegistry

PERMIT_ALL = Policy(
    default_class=ActionClass.AUTO,
    rules=[PolicyRule(tool="*", action="*", action_class=ActionClass.AUTO)],
)


class ScriptedLLM:
    """Deterministic fake: returns queued responses, records every call."""

    def __init__(self, responses: list[ChatResponse | Exception]) -> None:
        self.responses = list(responses)
        self.i = 0
        self.calls: list[dict[str, object]] = []

    async def chat(
        self, model: str, messages: list[dict], tools=None, think: bool = False
    ) -> ChatResponse:
        self.calls.append({"model": model, "messages": messages, "tools": tools, "think": think})
        if self.i >= len(self.responses):
            raise AssertionError("scripted LLM ran out of responses")
        item = self.responses[self.i]
        self.i += 1
        if isinstance(item, Exception):
            raise item
        return item


def registry_with(*tools: Tool) -> ToolRegistry:
    reg = ToolRegistry()
    for t in tools:
        reg.register(t)
    return reg


class RecordingBus(EventBus):
    def __init__(self) -> None:
        super().__init__()
        self.events: list[StepEvent] = []

        async def record(event: StepEvent) -> None:
            self.events.append(event)

        self.subscribe(record)

    def kinds(self) -> list[str]:
        return [e.kind for e in self.events]


async def _no_sleep(_seconds: float) -> None:
    pass


def deps(llm: ScriptedLLM, reg: ToolRegistry, bus: EventBus, **kw) -> AgentDeps:
    return AgentDeps(
        llm=llm, registry=reg, bus=bus, policy=kw.pop("policy", PERMIT_ALL), sleeper=_no_sleep, **kw
    )


PLAN = ChatResponse(content="1. Read the documents\n2. Compute tax\n3. Draft the email")


class TestHappyPath:
    async def test_plan_then_tools_then_done(self) -> None:
        calls: list[dict] = []

        def extract(args: dict) -> object:
            calls.append(args)
            return {"text": "...form16 text..."}

        def compute(args: dict) -> object:
            calls.append(args)
            return {"total_tax": 97_500}

        reg = registry_with(
            Tool(name="pdf.extract", description="d", parameters={}, handler=extract),
            Tool(name="tax.compute", description="d", parameters={}, handler=compute),
        )
        llm = ScriptedLLM(
            [
                PLAN,
                ChatResponse(
                    tool_calls=[ToolCall(name="pdf.extract", arguments={"path": "f16.pdf"})]
                ),
                ChatResponse(
                    tool_calls=[ToolCall(name="tax.compute", arguments={"regime": "new"})]
                ),
                ChatResponse(content="Computation sheet built; draft queued."),
            ]
        )
        bus = RecordingBus()
        outcome = await run_agent(
            "Sharma ji ka ITR ready karo",
            deps(llm, reg, bus, model_name="qwen3:4b"),
            allowed_tools=["pdf.extract", "tax.compute"],
        )
        assert outcome.status == "done"
        assert outcome.steps_used == 2
        assert calls == [{"path": "f16.pdf"}, {"regime": "new"}]
        kinds = bus.kinds()
        assert kinds[0] == "plan"
        assert "approval_required" not in kinds
        assert kinds[-1] == "job_done"

    async def test_model_sees_only_allowed_tools(self) -> None:
        reg = registry_with(
            Tool(name="pdf.extract", description="d", parameters={}, handler=lambda a: {}),
            Tool(name="tax.compute", description="d", parameters={}, handler=lambda a: {}),
            Tool(name="outbox.queue_email", description="d", parameters={}, handler=lambda a: {}),
        )
        llm = ScriptedLLM([PLAN, ChatResponse(content="nothing to do")])
        bus = RecordingBus()
        await run_agent("prep", deps(llm, reg, bus), allowed_tools=["pdf.extract"])
        seen = llm.calls[1]["tools"]
        names = [t.name for t in seen]  # type: ignore[attr-defined]
        assert names == ["pdf.extract"]


class TestErrorRecovery:
    async def test_invalid_tool_call_is_repaired(self) -> None:
        reg = registry_with(
            Tool(
                name="pdf.extract", description="d", parameters={}, handler=lambda a: {"text": "ok"}
            )
        )
        llm = ScriptedLLM(
            [
                PLAN,
                ChatResponse(tool_calls=[ToolCall(name="ghost.tool", arguments={})]),
                ChatResponse(
                    tool_calls=[ToolCall(name="pdf.extract", arguments={"path": "f.pdf"})]
                ),
                ChatResponse(content="done"),
            ]
        )
        bus = RecordingBus()
        outcome = await run_agent("do it", deps(llm, reg, bus), allowed_tools=["pdf.extract"])
        assert outcome.status == "done"
        # the loop told the model about the unknown tool and recovered
        repair_messages = [m for c in llm.calls for m in c["messages"]]  # type: ignore[index]
        assert any("ghost.tool" in str(m.get("content", "")) for m in repair_messages)

    async def test_unparseable_arguments_trigger_retry(self) -> None:
        reg = registry_with(
            Tool(name="tax.compute", description="d", parameters={}, handler=lambda a: {"ok": True})
        )
        llm = ScriptedLLM(
            [
                PLAN,
                ToolCallError("unparseable tool arguments"),
                ChatResponse(
                    tool_calls=[ToolCall(name="tax.compute", arguments={"regime": "new"})]
                ),
                ChatResponse(content="done"),
            ]
        )
        bus = RecordingBus()
        outcome = await run_agent("compute", deps(llm, reg, bus), allowed_tools=["tax.compute"])
        assert outcome.status == "done"

    async def test_failing_tool_is_retried_then_recovers(self) -> None:
        attempts = {"n": 0}

        def flaky(_args: dict) -> object:
            attempts["n"] += 1
            if attempts["n"] == 1:
                raise RuntimeError("transient disk hiccup")
            return {"text": "recovered"}

        sleeps: list[float] = []

        async def sleeper(seconds: float) -> None:
            sleeps.append(seconds)

        reg = registry_with(Tool(name="pdf.extract", description="d", parameters={}, handler=flaky))
        llm = ScriptedLLM(
            [
                PLAN,
                ChatResponse(tool_calls=[ToolCall(name="pdf.extract", arguments={})]),
                ChatResponse(content="done"),
            ]
        )
        bus = RecordingBus()
        d = deps(llm, reg, bus)
        d.sleeper = sleeper
        outcome = await run_agent("extract", d, allowed_tools=["pdf.extract"])
        assert outcome.status == "done"
        assert attempts["n"] == 2
        assert sleeps  # backoff happened

    async def test_step_budget_exceeded_hands_off(self) -> None:
        def work(_args: dict) -> object:
            return {"ok": True}

        reg = registry_with(Tool(name="pdf.extract", description="d", parameters={}, handler=work))
        responses: list[ChatResponse | Exception] = [PLAN] + [
            ChatResponse(tool_calls=[ToolCall(name="pdf.extract", arguments={})]) for _ in range(30)
        ]
        llm = ScriptedLLM(responses)
        bus = RecordingBus()
        d = deps(llm, reg, bus)
        d.step_budget = 3
        outcome = await run_agent("loop forever", d, allowed_tools=["pdf.extract"])
        assert outcome.status == "budget_exceeded"
        assert "error" in bus.kinds()
        assert "tried" in outcome.summary.lower()


class TestApprovalPause:
    def _reg(self) -> tuple[ToolRegistry, dict[str, int]]:
        hits: dict[str, int] = {"n": 0}

        def queue(_args: dict) -> object:
            hits["n"] += 1
            return {"queued": True}

        reg = registry_with(
            Tool(name="outbox.queue_email", description="d", parameters={}, handler=queue)
        )
        return reg, hits

    async def test_needs_approval_calls_the_callback(self) -> None:
        reg, hits = self._reg()
        gate = Policy(
            default_class=ActionClass.AUTO,
            rules=[
                PolicyRule(
                    tool="*", action="outbox.queue_email", action_class=ActionClass.NEEDS_APPROVAL
                )
            ],
        )
        llm = ScriptedLLM(
            [
                PLAN,
                ChatResponse(
                    tool_calls=[ToolCall(name="outbox.queue_email", arguments={"to": "x"})]
                ),
                ChatResponse(content="queued after approval"),
            ]
        )
        bus = RecordingBus()
        asked: list[ToolCall] = []

        async def approve(call: ToolCall, _tool: object) -> ApprovalDecision:
            asked.append(call)
            return ApprovalDecision(decision="approve")

        outcome = await run_agent(
            "draft the email",
            deps(llm, reg, bus, policy=gate, approval=approve),
            allowed_tools=["outbox.queue_email"],
        )
        assert outcome.status == "done"
        assert asked and asked[0].arguments == {"to": "x"}
        assert hits["n"] == 1
        assert "approval_required" in bus.kinds()

    async def test_rejected_action_is_not_executed(self) -> None:
        reg, hits = self._reg()
        gate = Policy(
            default_class=ActionClass.AUTO,
            rules=[
                PolicyRule(
                    tool="*", action="outbox.queue_email", action_class=ActionClass.NEEDS_APPROVAL
                )
            ],
        )
        llm = ScriptedLLM(
            [
                PLAN,
                ChatResponse(
                    tool_calls=[ToolCall(name="outbox.queue_email", arguments={"to": "x"})]
                ),
                ChatResponse(content="aborted the send"),
            ]
        )
        bus = RecordingBus()

        async def reject(_call: ToolCall, _tool: object) -> ApprovalDecision:
            return ApprovalDecision(decision="reject")

        outcome = await run_agent(
            "draft the email",
            deps(llm, reg, bus, policy=gate, approval=reject),
            allowed_tools=["outbox.queue_email"],
        )
        assert outcome.status == "done"
        assert hits["n"] == 0  # never executed

    async def test_no_approver_connected_means_handoff(self) -> None:
        reg, _hits = self._reg()
        gate = Policy(
            default_class=ActionClass.AUTO,
            rules=[
                PolicyRule(
                    tool="*", action="outbox.queue_email", action_class=ActionClass.NEEDS_APPROVAL
                )
            ],
        )
        llm = ScriptedLLM(
            [
                PLAN,
                ChatResponse(
                    tool_calls=[ToolCall(name="outbox.queue_email", arguments={"to": "x"})]
                ),
            ]
        )
        bus = RecordingBus()
        outcome = await run_agent(
            "draft the email",
            deps(llm, reg, bus, policy=gate, approval=None),
            allowed_tools=["outbox.queue_email"],
        )
        assert outcome.status == "handoff"
        assert "outbox.queue_email" in outcome.summary

    async def test_forbidden_action_never_reaches_the_handler(self) -> None:
        hits: dict[str, int] = {"n": 0}

        def file_it(_args: dict) -> object:
            hits["n"] += 1
            return {"filed": True}

        reg = registry_with(
            Tool(name="tax.file_return", description="d", parameters={}, handler=file_it)
        )
        gate = Policy(
            default_class=ActionClass.AUTO,
            rules=[
                PolicyRule(tool="*", action="tax.file_return", action_class=ActionClass.FORBIDDEN)
            ],
        )
        llm = ScriptedLLM(
            [
                PLAN,
                ChatResponse(tool_calls=[ToolCall(name="tax.file_return", arguments={})]),
                ChatResponse(content="understood, will not file"),
            ]
        )
        bus = RecordingBus()
        outcome = await run_agent(
            "file it", deps(llm, reg, bus, policy=gate), allowed_tools=["tax.file_return"]
        )
        assert outcome.status == "done"
        assert hits["n"] == 0


class TestContextInjection:
    async def test_memory_and_skill_bodies_reach_the_planner(self, tmp_path: Path) -> None:
        mem = MemoryStore(make_engine(tmp_path / "mem.db"))
        mem.add_note("client_01", "fact", "Sharma prefers the new regime.")
        skill = Skill(
            name="itr-prep",
            description="Prepare an ITR",
            allowed_tools=["pdf.extract"],
            body="Always reconcile AIS before computing.",
        )
        reg = registry_with(
            Tool(name="pdf.extract", description="d", parameters={}, handler=lambda a: {})
        )
        llm = ScriptedLLM([PLAN, ChatResponse(content="done")])
        bus = RecordingBus()
        d = deps(llm, reg, bus)
        d.memory = mem
        await run_agent(
            "prep Sharma",
            d,
            client_id="client_01",
            skills=[skill],
            allowed_tools=["pdf.extract"],
        )
        system = llm.calls[0]["messages"][0]["content"]  # type: ignore[index]
        assert "Sharma prefers the new regime." in system
        assert "Always reconcile AIS before computing." in system

    async def test_planning_call_uses_non_thinking_mode_for_latency(self) -> None:
        reg = registry_with(
            Tool(name="pdf.extract", description="d", parameters={}, handler=lambda a: {})
        )
        llm = ScriptedLLM([PLAN, ChatResponse(content="done")])
        bus = RecordingBus()
        await run_agent("x", deps(llm, reg, bus), allowed_tools=["pdf.extract"])
        # Planning intentionally disables thinking mode for responsive local latency (c3d18b9)
        assert llm.calls[0]["think"] is False
        assert llm.calls[1]["think"] is False
