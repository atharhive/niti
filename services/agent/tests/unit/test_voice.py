"""Voice: push-to-talk STT, spoken summaries, command routing (F6).

The real engines (faster-whisper, Piper) are optional extras (ADR-0002);
everything here is protocol-first and fully fake-testable.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from niti.voice.routing import route_transcript
from niti.voice.stt import FakeSTT
from niti.voice.tts import FakeTTS


class TestRouting:
    def test_hinglish_itr_instruction_routes_to_itr_prep(self) -> None:
        command = route_transcript("Sharma ji ka ITR ready karo")
        assert command.skill == "itr-prep"
        assert command.instruction == "Sharma ji ka ITR ready karo"

    def test_tally_instruction_routes_to_tally_entry(self) -> None:
        command = route_transcript("Ab Tally mein Sharma ka ledger bana do")
        assert command.skill == "tally-entry"

    def test_email_instruction_routes_to_followup(self) -> None:
        command = route_transcript("Sharma ko clarification email bhejo")
        assert command.skill == "client-followup"

    def test_unrecognized_goes_to_unknown_low_confidence(self) -> None:
        command = route_transcript("aaj mausam kaisa hai")
        assert command.skill == "unknown"
        assert command.confidence == "low"

    def test_case_and_punctuation_do_not_matter(self) -> None:
        assert route_transcript("ITR READY KARO!").skill == "itr-prep"


class TestFakeEngines:
    async def test_fake_stt_returns_scripted_transcript(self, tmp_path: Path) -> None:
        wav = tmp_path / "clip.wav"
        wav.write_bytes(b"RIFFfake")
        stt = FakeSTT(["Sharma ji ka ITR ready karo"])
        transcript = await stt.transcribe(wav)
        assert transcript.text == "Sharma ji ka ITR ready karo"

    async def test_fake_tts_writes_audio_and_records_language(self, tmp_path: Path) -> None:
        tts = FakeTTS(out_dir=tmp_path)
        path = await tts.speak("Draft ready hai.", language="hi-IN")
        assert path.exists()
        assert tts.spoken == [("Draft ready hai.", "hi-IN")]


class TestRealAdaptersFailSoftWithoutExtras:
    async def test_whisper_unavailable_message(self, tmp_path: Path) -> None:
        from niti.voice.stt import WhisperSTT

        wav = tmp_path / "clip.wav"
        wav.write_bytes(b"RIFF")
        stt = WhisperSTT()
        with pytest.raises(ImportError, match="faster-whisper"):
            await stt.transcribe(wav)

    async def test_piper_unavailable_message(self, tmp_path: Path) -> None:
        from niti.voice.tts import PiperTTS

        with pytest.raises(ImportError, match="piper"):
            await PiperTTS().speak("hello", language="en-IN")
