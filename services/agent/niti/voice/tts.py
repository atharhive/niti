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
    """Real TTS via the piper CLI (piper1-gpl, GPL-3.0 — ADR-0002, optional).

    Uses the documented CLI contract (`piper --model VOICE --output_file F`)
    so it works across piper builds; verified on the laptop per docs/DEMO.md.
    """

    def __init__(self, voices_dir: Path | None = None) -> None:
        self.voices_dir = voices_dir or Path.home() / ".local" / "share" / "piper-voices"

    async def speak(self, text: str, language: VoiceLanguage) -> Path:
        import asyncio
        import shutil
        import tempfile

        if shutil.which("piper") is None:
            raise ImportError(
                "piper CLI not found; it is GPL-3.0 and optional — install the "
                "voice extras on the laptop with: pip install -e '.[voice]'"
            )
        voice = _VOICES[language]
        model = self.voices_dir / f"{voice}.onnx"
        if not model.exists():
            raise FileNotFoundError(
                f"voice {voice} missing; download it from rhasspy/piper-voices "
                f"into {self.voices_dir}"
            )
        out_path = Path(tempfile.mkstemp(suffix=".wav")[1])
        process = await asyncio.create_subprocess_exec(
            "piper",
            "--model",
            str(model),
            "--output_file",
            str(out_path),
            stdin=asyncio.subprocess.PIPE,
        )
        await process.communicate(text.encode())
        return out_path
