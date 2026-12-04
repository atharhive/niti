"""Ollama client: tags/pull/ps/chat/generate over HTTP, mocked with respx."""

from __future__ import annotations

import json

import httpx
import pytest
import respx

from niti.llm.ollama import OllamaClient, PullProgress, ToolCall, ToolSpec

BASE = "http://localhost:11434"


@respx.mock
async def test_list_models() -> None:
    respx.get(f"{BASE}/api/tags").mock(
        return_value=httpx.Response(
            200, json={"models": [{"name": "qwen3:4b"}, {"name": "qwen2.5vl:3b"}]}
        )
    )
    async with OllamaClient(BASE) as client:
        assert await client.list_models() == ["qwen3:4b", "qwen2.5vl:3b"]


@respx.mock
async def test_model_installed() -> None:
    respx.get(f"{BASE}/api/tags").mock(
        return_value=httpx.Response(200, json={"models": [{"name": "qwen3:4b"}]})
    )
    async with OllamaClient(BASE) as client:
        assert await client.model_installed("qwen3:4b") is True
        assert await client.model_installed("qwen3:8b") is False


@respx.mock
async def test_pull_streams_progress_events() -> None:
    ndjson = (
        b'{"status": "pulling manifest"}\n'
        b'{"status": "downloading", "digest": "abc", "completed": 50, "total": 100}\n'
        b'{"status": "downloading", "digest": "abc", "completed": 100, "total": 100}\n'
        b'{"status": "success"}\n'
    )
    route = respx.post(f"{BASE}/api/pull").mock(return_value=httpx.Response(200, content=ndjson))
    events: list[PullProgress] = []
    async with OllamaClient(BASE) as client:
        await client.pull("qwen3:4b", on_progress=events.append)
    assert route.called
    assert json.loads(route.calls[0].request.content)["name"] == "qwen3:4b"
    assert events[0].status == "pulling manifest"
    assert events[-2].completed == 100 and events[-2].total == 100
    assert events[-1].done is True


@respx.mock
async def test_ensure_installed_skips_pull_when_present() -> None:
    respx.get(f"{BASE}/api/tags").mock(
        return_value=httpx.Response(200, json={"models": [{"name": "qwen3:4b"}]})
    )
    pull = respx.post(f"{BASE}/api/pull").mock(return_value=httpx.Response(200))
    async with OllamaClient(BASE) as client:
        await client.ensure_installed("qwen3:4b")
    assert not pull.called


@respx.mock
async def test_chat_returns_parsed_tool_calls() -> None:
    respx.post(f"{BASE}/api/chat").mock(
        return_value=httpx.Response(
            200,
            json={
                "message": {
                    "role": "assistant",
                    "content": "",
                    "tool_calls": [
                        {"function": {"name": "tax.compute", "arguments": '{"regime": "new"}'}}
                    ],
                },
                "done": True,
            },
        )
    )
    async with OllamaClient(BASE) as client:
        reply = await client.chat(
            model="qwen3:4b",
            messages=[{"role": "user", "content": "compute tax"}],
            tools=[
                ToolSpec(
                    name="tax.compute", description="Compute tax", parameters={"type": "object"}
                )
            ],
        )
    assert reply.content == ""
    assert reply.tool_calls == [ToolCall(name="tax.compute", arguments={"regime": "new"})]


@respx.mock
async def test_invalid_tool_arguments_surface_as_error() -> None:
    from niti.llm.ollama import ToolCallError

    respx.post(f"{BASE}/api/chat").mock(
        return_value=httpx.Response(
            200,
            json={
                "message": {
                    "role": "assistant",
                    "content": "",
                    "tool_calls": [{"function": {"name": "tax.compute", "arguments": "{not json"}}],
                },
                "done": True,
            },
        )
    )
    async with OllamaClient(BASE) as client:
        with pytest.raises(ToolCallError):
            await client.chat(model="qwen3:4b", messages=[{"role": "user", "content": "go"}])


@respx.mock
async def test_unload_uses_generate_with_keep_alive_zero() -> None:
    route = respx.post(f"{BASE}/api/generate").mock(
        return_value=httpx.Response(200, json={"done": True})
    )
    async with OllamaClient(BASE) as client:
        await client.unload("qwen3:4b")
    payload = json.loads(route.calls[0].request.content)
    assert payload["model"] == "qwen3:4b"
    assert payload["keep_alive"] == 0


@respx.mock
async def test_chat_payload_carries_think_flag_and_keep_alive() -> None:
    route = respx.post(f"{BASE}/api/chat").mock(
        return_value=httpx.Response(
            200, json={"message": {"role": "assistant", "content": "ok"}, "done": True}
        )
    )
    async with OllamaClient(BASE) as client:
        await client.chat(
            model="qwen3:4b",
            messages=[{"role": "user", "content": "hi"}],
            think=True,
            keep_alive_minutes=30,
        )
    payload = json.loads(route.calls[0].request.content)
    assert payload["think"] is True
    assert payload["keep_alive"] == "30m"


@respx.mock
async def test_server_error_raises_with_status() -> None:
    respx.post(f"{BASE}/api/chat").mock(return_value=httpx.Response(500, text="boom"))
    async with OllamaClient(BASE) as client:
        with pytest.raises(RuntimeError, match="500"):
            await client.chat(model="qwen3:4b", messages=[{"role": "user", "content": "hi"}])
