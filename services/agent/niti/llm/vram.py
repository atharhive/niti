"""VRAM swap: run the vision model by evicting the text model (4 GB cards).

The operator loop enters this context for a vision run and leaves it restored.
The feed shows "Switching to vision mode…" around this (api layer).
"""

from __future__ import annotations

from collections.abc import Callable
from types import TracebackType

from niti.llm.ollama import OllamaClient, PullProgress


def _noop(_event: PullProgress) -> None:
    pass


class _VisionSwap:
    def __init__(
        self,
        client: OllamaClient,
        text_model: str,
        vision_model: str,
        on_progress: Callable[[PullProgress], None],
        keep_alive_minutes: int,
    ) -> None:
        self._client = client
        self._text_model = text_model
        self._vision_model = vision_model
        self._on_progress = on_progress
        self._keep_alive_minutes = keep_alive_minutes

    async def __aenter__(self) -> _VisionSwap:
        await self._client.unload(self._text_model)
        await self._client.ensure_installed(self._vision_model, self._on_progress)
        await self._client.load(self._vision_model, self._keep_alive_minutes)
        return self

    async def __aexit__(
        self,
        _exc_type: type[BaseException] | None,
        _exc: BaseException | None,
        _tb: TracebackType | None,
    ) -> None:
        await self._client.unload(self._vision_model)
        await self._client.load(self._text_model, self._keep_alive_minutes)


def swap_to_vision(
    client: OllamaClient,
    text_model: str,
    vision_model: str,
    on_progress: Callable[[PullProgress], None] = _noop,
    keep_alive_minutes: int = 5,
) -> _VisionSwap:
    """Evict the text model, load the vision model; restore on exit."""
    return _VisionSwap(client, text_model, vision_model, on_progress, keep_alive_minutes)
