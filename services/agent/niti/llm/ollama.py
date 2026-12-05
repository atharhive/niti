"""Async Ollama client — thin, typed, and fully mockable with respx.

All AI runs on localhost (architecture invariant 1). Tool calls are parsed into
typed models; unparseable arguments raise ToolCallError for the agent loop's
repair path (F2 error recovery).
"""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any

import httpx
from pydantic import BaseModel, ConfigDict, Field

Message = dict[str, Any]  # {"role": ..., "content": ...}


class ToolSpec(BaseModel):
    """One tool as Ollama sees it: name, description, JSON-schema parameters."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str
    description: str
    parameters: dict[str, Any] = Field(default_factory=dict)


class ToolCall(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str
    arguments: dict[str, Any] = Field(default_factory=dict)


class PullProgress(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True)

    status: str
    completed: int | None = None
    total: int | None = None

    @property
    def done(self) -> bool:
        return self.status == "success"


class ChatResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    content: str = ""
    tool_calls: list[ToolCall] = Field(default_factory=list)
    done: bool = True


class ToolCallError(ValueError):
    """The model returned a tool call whose arguments are not valid JSON."""


class OllamaError(RuntimeError):
    """A non-2xx response from the Ollama server."""


def _default_progress(_event: PullProgress) -> None:
    pass


class OllamaClient:
    def __init__(self, base_url: str, timeout: float = 180.0) -> None:
        self._client = httpx.AsyncClient(base_url=base_url, timeout=timeout, trust_env=False)

    async def __aenter__(self) -> OllamaClient:
        return self

    async def __aexit__(self, *_exc: object) -> None:
        await self.aclose()

    async def aclose(self) -> None:
        await self._client.aclose()

    @staticmethod
    def _check(response: httpx.Response) -> None:
        if not response.is_success:
            raise OllamaError(f"ollama {response.status_code}: {response.text[:200]}")

    async def list_models(self) -> list[str]:
        response = await self._client.get("/api/tags")
        self._check(response)
        return [str(m["name"]) for m in response.json().get("models", [])]

    async def model_installed(self, name: str) -> bool:
        return name in await self.list_models()

    async def loaded_models(self) -> list[str]:
        response = await self._client.get("/api/ps")
        self._check(response)
        return [str(m["name"]) for m in response.json().get("models", [])]

    async def pull(self, name: str, on_progress: Callable[[PullProgress], None]) -> None:
        """Stream a model pull, invoking on_progress for every event."""
        async with self._client.stream(
            "POST", "/api/pull", json={"name": name, "stream": True}
        ) as response:
            if not response.is_success:
                await response.aread()  # streaming bodies must be read before .text
                self._check(response)
            async for line in response.aiter_lines():
                if not line.strip():
                    continue
                event = PullProgress.model_validate(json.loads(line))
                on_progress(event)
                if event.done:
                    return

    async def ensure_installed(
        self, name: str, on_progress: Callable[[PullProgress], None] = _default_progress
    ) -> None:
        """Pull the model if it is not already present locally."""
        if await self.model_installed(name):
            return
        try:
            await self.pull(name, on_progress)
        except OllamaError as err:
            raise OllamaError(f"could not install model {name!r}: {err}") from err

    async def chat(
        self,
        model: str,
        messages: list[Message],
        tools: list[ToolSpec] | None = None,
        think: bool = False,
        images: list[str] | None = None,
        keep_alive_minutes: int = 5,
        response_format: dict[str, Any] | None = None,
    ) -> ChatResponse:
        """One chat turn. `think` is OFF by default (speed) per config/models.yaml."""
        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "think": think,
            "stream": False,
            "options": {"num_predict": 256},
            "keep_alive": f"{keep_alive_minutes}m",
        }
        if response_format is not None:
            payload["format"] = response_format
        if tools:
            payload["tools"] = [{"type": "function", "function": t.model_dump()} for t in tools]
        if images:
            payload.setdefault("messages", [])[-1]["images"] = images

        response = await self._client.post("/api/chat", json=payload)
        self._check(response)
        data = response.json()
        message = data.get("message", {})

        tool_calls: list[ToolCall] = []
        for raw in message.get("tool_calls", []):
            function = raw.get("function", {})
            args_raw = function.get("arguments", "{}")
            try:
                arguments = json.loads(args_raw) if isinstance(args_raw, str) else dict(args_raw)
            except json.JSONDecodeError as err:
                raise ToolCallError(f"unparseable tool arguments from model: {args_raw!r}") from err
            tool_calls.append(ToolCall(name=str(function.get("name", "")), arguments=arguments))

        return ChatResponse(
            content=str(message.get("content", "")),
            tool_calls=tool_calls,
            done=bool(data.get("done", True)),
        )

    async def unload(self, model: str) -> None:
        """Free the model's memory (keep_alive 0) via the generate endpoint."""
        response = await self._client.post("/api/generate", json={"model": model, "keep_alive": 0})
        self._check(response)

    async def load(self, model: str, keep_alive_minutes: int = 5) -> None:
        """Bring a model into memory without generating (empty-prompt generate)."""
        response = await self._client.post(
            "/api/generate", json={"model": model, "keep_alive": f"{keep_alive_minutes}m"}
        )
        self._check(response)
