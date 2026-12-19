"""The agent loop: plan -> act -> observe -> reflect (F2).

Deterministic control flow around the model: one tool call per turn, retries
with backoff, invalid-call repair, a hard step budget, and approval pauses.
The LLM never does arithmetic (ADR-0004) — it only chooses and explains tools.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

from pydantic import BaseModel, ConfigDict

from niti.approvals.policy import ActionClass, Policy, classify
from niti.core.events import EventBus, Provenance, StepEvent
from niti.core.grounding import verify_summary_grounding
from niti.core.skills import Skill
from niti.llm.ollama import ChatResponse, ToolCall, ToolCallError
from niti.storage.db import MemoryStore
from niti.tools.registry import Tool, ToolRegistry

DETERMINISTIC_MATH_TOOLS: frozenset[str] = frozenset(
    {"tax.compute", "tax.reconcile", "excel.build_computation"}
)

Sleeper = Callable[[float], Awaitable[None]]

_PLAN_REQUEST = (
    "First reply with a short numbered plan. "
    "Then execute one tool call per turn. "
    "When the job is complete, reply with a short summary and no tool calls."
)


class LLMProtocol(Protocol):
    async def chat(
        self,
        model: str,
        messages: list[dict[str, Any]],
        tools: list[Any] | None = None,
        think: bool = False,
    ) -> ChatResponse: ...


class ApprovalDecision(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    decision: Literal["approve", "edit", "reject"]
    args: dict[str, Any] | None = None


ApprovalCallback = Callable[[ToolCall, Tool], Awaitable[ApprovalDecision]]


@dataclass
class AgentDeps:
    llm: LLMProtocol
    registry: ToolRegistry
    bus: EventBus
    policy: Policy
    memory: MemoryStore | None = None
    approval: ApprovalCallback | None = None
    model_name: str = "qwen3:4b"
    step_budget: int = 25
    max_retries: int = 2
    sleeper: Sleeper = field(default=asyncio.sleep)


class AgentOutcome(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    status: Literal["done", "budget_exceeded", "handoff"]
    summary: str
    steps_used: int


def _summarize(data: Any) -> str:
    return json.dumps(data, default=str)[:1500]


def _system_prompt(skills: list[Skill], notes: list[Any]) -> str:
    lines = [
        "You are Niti, a fully local assistant for an Indian CA firm.",
        "Hard rules:",
        "- Never invent or compute rupee figures yourself; every number comes from a tool result.",
        "- One tool call per turn. Use only the tools offered.",
        "- If a tool fails twice, adjust your approach or finish with what you have.",
    ]
    for skill in skills:
        lines.append(f"\n## Skill: {skill.name}\n{skill.body}")
    if notes:
        lines.append("\n## Known about this client")
        lines.extend(f"- {n.content}" for n in notes)
    return "\n".join(lines)


async def _emit(
    bus: EventBus,
    kind: str,
    step: int,
    title: str,
    detail: str | None = None,
    *,
    provenance: Provenance | None = None,
    ungrounded_figures: list[str] | None = None,
) -> None:
    await bus.emit(
        StepEvent(
            kind=kind,
            step=step,
            title=title,
            detail=detail,
            provenance=provenance,
            ungrounded_figures=ungrounded_figures or [],
        )
    )


async def run_agent(
    instruction: str,
    deps: AgentDeps,
    *,
    client_id: str | None = None,
    skills: list[Skill] | None = None,
    allowed_tools: list[str] | None = None,
) -> AgentOutcome:
    """Run one job end to end. Emits events for the live feed throughout."""
    skills = skills or []
    notes = deps.memory.notes_for(client_id) if (deps.memory and client_id) else []
    messages: list[dict[str, Any]] = [
        {"role": "system", "content": _system_prompt(skills, notes)},
        {"role": "user", "content": f"{instruction}\n\n{_PLAN_REQUEST}"},
    ]

    plan = await deps.llm.chat(deps.model_name, messages, tools=None, think=False)
    await _emit(
        deps.bus,
        "plan",
        0,
        "Step plan",
        plan.content[:500],
        provenance="ai_summary_unverified",
    )
    messages.append({"role": "assistant", "content": plan.content})
    messages.append({"role": "user", "content": "Begin. One tool call per turn."})

    available = deps.registry.names() if allowed_tools is None else allowed_tools
    specs = deps.registry.specs_for(available)
    tool_payloads: list[Any] = []
    steps = 0

    while steps < deps.step_budget:
        try:
            response = await deps.llm.chat(deps.model_name, messages, tools=specs, think=False)
        except ToolCallError as err:
            steps += 1
            messages.append({"role": "assistant", "content": "(attempted an invalid tool call)"})
            messages.append(
                {
                    "role": "user",
                    "content": f"Your last tool call was invalid: {err}. Retry with a valid tool.",
                }
            )
            continue

        if not response.tool_calls:
            grounded, ungrounded = verify_summary_grounding(response.content, tool_payloads)
            await _emit(
                deps.bus,
                "job_done",
                steps,
                "Job done",
                response.content[:500],
                provenance="ai_summary_grounded" if grounded else "ai_summary_unverified",
                ungrounded_figures=ungrounded,
            )
            return AgentOutcome(status="done", summary=response.content, steps_used=steps)

        call = response.tool_calls[0]
        steps += 1
        await _emit(deps.bus, "tool_call", steps, call.name, json.dumps(call.arguments)[:400])

        try:
            if call.name not in available:
                raise KeyError(call.name)
            tool = deps.registry.get(call.name)
        except KeyError:
            messages.append({"role": "assistant", "content": f"(called unknown tool {call.name})"})
            messages.append(
                {
                    "role": "user",
                    "content": f"Unknown tool {call.name!r}. Use only the provided tools.",
                }
            )
            continue

        action = classify(call.name, deps.policy)
        if action is ActionClass.FORBIDDEN:
            messages.append({"role": "assistant", "content": f"(attempted {call.name})"})
            messages.append(
                {
                    "role": "user",
                    "content": (
                        f"Policy forbids {call.name}. Never attempt it again; "
                        "continue with allowed steps."
                    ),
                }
            )
            continue

        if action is ActionClass.NEEDS_APPROVAL:
            await _emit(
                deps.bus,
                "approval_required",
                steps,
                f"Approval needed: {call.name}",
                json.dumps(call.arguments)[:400],
            )
            if deps.approval is None:
                return AgentOutcome(
                    status="handoff",
                    summary=f"Approval required for {call.name}; no approver connected.",
                    steps_used=steps,
                )
            decision = await deps.approval(call, tool)
            if decision.decision == "reject":
                messages.append({"role": "assistant", "content": f"(asked to run {call.name})"})
                messages.append(
                    {
                        "role": "user",
                        "content": (
                            f"The CA rejected {call.name}. Do not retry it; "
                            "continue with other steps."
                        ),
                    }
                )
                continue
            if decision.decision == "edit" and decision.args is not None:
                call = ToolCall(name=call.name, arguments=decision.args)

        result = None
        for attempt in range(deps.max_retries + 1):
            result = deps.registry.run(call.name, call.arguments)
            if result is not None and result.ok:
                break
            if attempt < deps.max_retries:
                await deps.sleeper(0.5 * (attempt + 1))
        assert result is not None

        if result.ok:
            tool_payloads.append(result.data)
            prov: Provenance = (
                "deterministic_math"
                if call.name in DETERMINISTIC_MATH_TOOLS
                else "deterministic_tool"
            )
            await _emit(
                deps.bus, "tool_result", steps, call.name, _summarize(result.data), provenance=prov
            )
            observation = f"Tool {call.name} succeeded: {_summarize(result.data)}"
        else:
            await _emit(
                deps.bus,
                "tool_result",
                steps,
                call.name,
                f"error: {result.error}",
                provenance="system",
            )
            observation = (
                f"Tool {call.name} failed after retries: {result.error}. "
                "Adjust your approach or finish with what you have."
            )

        messages.append(
            {
                "role": "assistant",
                "content": f"Called {call.name} with {json.dumps(call.arguments)}.",
            }
        )
        messages.append({"role": "user", "content": observation})

    await _emit(
        deps.bus,
        "error",
        steps,
        "Step budget exceeded",
        "Handing off to the CA with progress so far.",
    )
    return AgentOutcome(
        status="budget_exceeded",
        summary=(
            f"Stopped after {steps} steps — handed off to the CA. "
            f"Here is what I tried: {plan.content[:300]}"
        ),
        steps_used=steps,
    )
