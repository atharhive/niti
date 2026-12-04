"""Input driver + screen capture protocols, with fakes for the test bench.

The real adapters (pyautogui/pynput, mss) live behind these protocols and
import their heavy libraries lazily — never on the CI box (ADR-0002).
"""

from __future__ import annotations

import hashlib
import threading
from typing import Protocol

from pydantic import BaseModel, ConfigDict


class Screen(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    png: bytes
    width: int
    height: int

    @property
    def sha256(self) -> str:
        return hashlib.sha256(self.png).hexdigest()


class ScreenSource(Protocol):
    async def capture(self) -> Screen: ...


class InputDriver(Protocol):
    def click(self, x: int, y: int) -> None: ...
    def double_click(self, x: int, y: int) -> None: ...
    def type_text(self, text: str) -> None: ...
    def hotkey(self, keys: str) -> None: ...
    def scroll(self, dy: int) -> None: ...


class FakeScreenSource:
    """Deterministic screens for tests; cycles when the script runs out."""

    def __init__(self, frames: list[bytes], width: int = 1920, height: int = 1080) -> None:
        self.frames = frames
        self.width = width
        self.height = height
        self.i = 0

    async def capture(self) -> Screen:
        frame = self.frames[self.i % len(self.frames)]
        self.i += 1
        return Screen(png=frame, width=self.width, height=self.height)


class FakeDriver:
    """Records every input; scriptable via subclasses."""

    def __init__(self) -> None:
        self.clicks: list[tuple[int, int]] = []
        self.double_clicks: list[tuple[int, int]] = []
        self.typed: list[str] = []
        self.hotkeys: list[str] = []
        self.scrolled: list[int] = []

    def click(self, x: int, y: int) -> None:
        self.clicks.append((x, y))

    def double_click(self, x: int, y: int) -> None:
        self.double_clicks.append((x, y))

    def type_text(self, text: str) -> None:
        self.typed.append(text)

    def hotkey(self, keys: str) -> None:
        self.hotkeys.append(keys)

    def scroll(self, dy: int) -> None:
        self.scrolled.append(dy)


class KillSwitch:
    """Esc-Esc: the CA takes over instantly."""

    def __init__(self) -> None:
        self._event = threading.Event()

    def engage(self) -> None:
        self._event.set()

    def is_set(self) -> bool:
        return self._event.is_set()
