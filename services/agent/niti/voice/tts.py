"""Text-to-speech. Piper (GPL-3.0, optional extra — ADR-0002) on the laptop."""

from __future__ import annotations

from pathlib import Path
from typing import Literal, Protocol

VoiceLanguage = Literal["en-IN", "hi-IN"]

_VOICES: dict[str, str] = {
    "en-IN": "en_IN-default-medium",
    "hi-IN": "hi_IN-pratham-medium",
}


class TTSEngine(Protocol):
    async def speak(self, text: str, language: VoiceLanguage) -> Path: ...


class FakeTTS:
    """Records what was said and writes a stub wav."""

    def __init__(self, out_dir: Path) -> None:
        self.out_dir = out_dir
        self.spoken: list[tuple[str, str]] = []

    async def speak(self, text: str, language: VoiceLanguage) -> Path:
        self.spoken.append((text, language))
        self.out_dir.mkdir(parents=True, exist_ok=True)
        path = self.out_dir / f"niti-{len(self.spoken)}.wav"
        path.write_bytes(b"RIFFstub")
        return path


class PiperTTS:
    """Real TTS via piper1-gpl — requires the [voice] extra (GPL, ADR-0002)."""

    def __init__(self, voices_dir: Path | None = None) -> None:
        self.voices_dir = voices_dir

    async def speak(self, text: str, language: VoiceLanguage) -> Path:
        try:
            import piper  # type: ignore[import-not-found]
        except ImportError as err:
            raise ImportError(
                "piper is not installed; it is GPL-3.0 and optional — install the "
                "voice extras on the laptop with: pip install -e '.[voice]'"
            ) from err
        import asyncio
        import tempfile

        voice = _VOICES[language]
        out_path = Path(tempfile.mkstemp(suffix=".wav")[1])
        await asyncio.to_thread(
            lambda: piper.run_piper(voice_name=voice, text=text, output_file=str(out_path))
        )
        return out_path
