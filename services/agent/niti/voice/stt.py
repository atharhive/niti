"""Speech-to-text. faster-whisper (small, int8) on the laptop; fakes in tests."""

from __future__ import annotations

from pathlib import Path
from typing import Protocol

from pydantic import BaseModel, ConfigDict


class Transcript(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    text: str
    language: str | None = None


class STTEngine(Protocol):
    async def transcribe(self, wav_path: Path) -> Transcript: ...


class FakeSTT:
    """Scripted transcripts; the UI shows them for CA confirmation anyway."""

    def __init__(self, scripted: list[str]) -> None:
        self.scripted = list(scripted)
        self.i = 0

    async def transcribe(self, wav_path: Path) -> Transcript:
        text = self.scripted[min(self.i, len(self.scripted) - 1)]
        self.i += 1
        return Transcript(text=text, language="hi")


class WhisperSTT:
    """Real STT via faster-whisper — requires the [voice] extra (ADR-0002)."""

    def __init__(self, model_size: str = "small") -> None:
        self.model_size = model_size
        self._model: object | None = None

    def _load(self) -> object:
        if self._model is None:
            try:
                from faster_whisper import WhisperModel  # type: ignore[import-not-found]
            except ImportError as err:
                raise ImportError(
                    "faster-whisper is not installed; install the voice extras on the "
                    "laptop with: pip install -e '.[voice]'"
                ) from err
            self._model = WhisperModel(self.model_size, device="cpu", compute_type="int8")
        return self._model

    async def transcribe(self, wav_path: Path) -> Transcript:
        import asyncio

        model = self._load()
        segments, info = await asyncio.to_thread(
            lambda: model.transcribe(str(wav_path))  # type: ignore[attr-defined]
        )
        text = " ".join(segment.text for segment in segments).strip()
        return Transcript(text=text, language=getattr(info, "language", None))
