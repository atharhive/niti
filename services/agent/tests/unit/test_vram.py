"""VRAM juggling: text and vision models cannot both fit in 4 GB.

swap_to_vision unloads the text model (keep_alive 0), loads the vision model,
and swaps back on exit. Unload/reload go through /api/generate (the real
Ollama contract for keep_alive control). Mocked with respx.
"""

from __future__ import annotations

import json

import httpx
import respx

from niti.llm.ollama import OllamaClient
from niti.llm.vram import swap_to_vision

BASE = "http://localhost:11434"


@respx.mock
async def test_swap_unloads_text_loads_vision_and_back() -> None:
    respx.get(f"{BASE}/api/tags").mock(
        return_value=httpx.Response(
            200, json={"models": [{"name": "qwen3:4b"}, {"name": "qwen2.5vl:3b"}]}
        )
    )
    generate = respx.post(f"{BASE}/api/generate").mock(
        return_value=httpx.Response(200, json={"done": True})
    )

    async with OllamaClient(BASE) as client:
        async with swap_to_vision(client, "qwen3:4b", "qwen2.5vl:3b"):
            first = json.loads(generate.calls[0].request.content)
            assert first["model"] == "qwen3:4b"
            assert first["keep_alive"] == 0

        payloads = [json.loads(c.request.content) for c in generate.calls]
        # exit: unload vision, then bring the text model back in
        assert payloads[-2]["model"] == "qwen2.5vl:3b"
        assert payloads[-2]["keep_alive"] == 0
        assert payloads[-1]["model"] == "qwen3:4b"
        assert payloads[-1]["keep_alive"] == "5m"


@respx.mock
async def test_swap_pulls_missing_vision_model() -> None:
    respx.get(f"{BASE}/api/tags").mock(
        return_value=httpx.Response(200, json={"models": [{"name": "qwen3:4b"}]})
    )
    respx.post(f"{BASE}/api/pull").mock(
        return_value=httpx.Response(200, content=b'{"status": "success"}\n')
    )
    respx.post(f"{BASE}/api/generate").mock(return_value=httpx.Response(200, json={"done": True}))
    async with OllamaClient(BASE) as client, swap_to_vision(client, "qwen3:4b", "qwen2.5vl:3b"):
        pass
    assert any("/api/pull" in str(c.request.url) for c in respx.calls)


@respx.mock
async def test_swap_fails_loudly_when_pull_fails() -> None:
    respx.get(f"{BASE}/api/tags").mock(
        return_value=httpx.Response(200, json={"models": [{"name": "qwen3:4b"}]})
    )
    respx.post(f"{BASE}/api/pull").mock(return_value=httpx.Response(404, text="model not found"))
    respx.post(f"{BASE}/api/generate").mock(return_value=httpx.Response(200, json={"done": True}))
    async with OllamaClient(BASE) as client:
        import pytest

        with pytest.raises(RuntimeError, match="install"):
            async with swap_to_vision(client, "qwen3:4b", "qwen2.5vl:3b"):
                pass
