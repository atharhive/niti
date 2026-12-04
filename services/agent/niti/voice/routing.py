"""Deterministic routing from voice transcripts to skills (F6.4).

The transcript is shown to the CA for confirmation before anything runs, so
routing only has to pick the right skill, never invent parameters.
"""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict

SkillName = Literal["itr-prep", "tally-entry", "client-followup", "unknown"]

_KEYWORDS: list[tuple[SkillName, tuple[str, ...]]] = [
    ("itr-prep", ("itr", "income tax", "return", "computation")),
    ("tally-entry", ("tally", "ledger", "voucher", "entry karo")),
    ("client-followup", ("email", "follow up", "followup", "bhejo", "clarification")),
]


class VoiceCommand(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    skill: SkillName
    instruction: str
    confidence: Literal["high", "low"]


def route_transcript(transcript: str) -> VoiceCommand:
    """Keyword routing over a normalized transcript (English/Hindi/Hinglish)."""
    normalized = re.sub(r"[^\w\s]", " ", transcript.lower()).strip()
    for skill, words in _KEYWORDS:
        if any(re.search(rf"\b{re.escape(word)}\b", normalized) for word in words):
            return VoiceCommand(skill=skill, instruction=transcript.strip(), confidence="high")
    return VoiceCommand(skill="unknown", instruction=transcript.strip(), confidence="low")
