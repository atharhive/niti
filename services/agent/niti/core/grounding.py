"""Deterministic numeric grounding check for LLM summaries (ADR-0007).

Extracts rupee/numeric figures emitted in free-form model prose (``job_done``)
and verifies every figure actually appeared in a verified deterministic tool
result during the same job. Never trusts LLM prose as ``Verified Math``.
"""

from __future__ import annotations

import re
from decimal import Decimal
from typing import Any

# Matches currency-prefixed figures (₹14,200 / Rs. 97,500 / INR 1,50,000) or
# formatted/standalone integers with >= 3 digits (ignoring small step indices,
# tax years like 2025/2026, and section numbers like 80C/87A/115BAC).
_CURRENCY_NUM_RE = re.compile(
    r"(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)",
    re.IGNORECASE,
)
_GROUPED_NUM_RE = re.compile(r"\b([0-9]{1,3}(?:,[0-9]{2,3})+)\b")
_PLAIN_NUM_RE = re.compile(r"(?<![A-Za-z0-9\-/])([0-9]{3,})(?![A-Za-z0-9\-/])")
_IGNORED_INTEGERS = frozenset({"2024", "2025", "2026", "2027", "2028"})


def _normalize_number(raw: str) -> str:
    cleaned = raw.replace(",", "").strip()
    if "." in cleaned:
        int_part, frac_part = cleaned.split(".", 1)
        if set(frac_part) == {"0"}:
            return str(int(int_part))
        return f"{int(int_part)}.{frac_part.rstrip('0')}"
    return str(int(cleaned))


def extract_numeric_tokens(text: str) -> list[str]:
    """Return deduplicated normalized numeric claims found in prose."""
    seen: list[str] = []

    def add(raw: str) -> None:
        norm = _normalize_number(raw)
        if norm in _IGNORED_INTEGERS:
            return
        if norm not in seen:
            seen.append(norm)

    for match in _CURRENCY_NUM_RE.finditer(text):
        add(match.group(1))
    for match in _GROUPED_NUM_RE.finditer(text):
        add(match.group(1))
    for match in _PLAIN_NUM_RE.finditer(text):
        add(match.group(1))
    return seen


def collect_payload_numbers(payloads: list[Any]) -> set[str]:
    """Flatten every numeric value appearing in verified tool output payloads."""
    found: set[str] = set()

    def walk(value: Any) -> None:
        if isinstance(value, bool) or value is None:
            return
        if isinstance(value, int):
            found.add(str(abs(value)))
            found.add(str(value))
            return
        if isinstance(value, Decimal):
            found.add(_normalize_number(str(value)))
            return
        if isinstance(value, dict):
            for v in value.values():
                walk(v)
            return
        if isinstance(value, (list, tuple, set)):
            for item in value:
                walk(item)
            return
        if isinstance(value, str):
            for tok in extract_numeric_tokens(value):
                found.add(tok)

    for payload in payloads:
        walk(payload)
    return found


def verify_summary_grounding(summary: str, payloads: list[Any]) -> tuple[bool, list[str]]:
    """Verify whether all numeric claims in ``summary`` exist in ``payloads``."""
    claimed = extract_numeric_tokens(summary)
    if not claimed:
        return True, []
    known = collect_payload_numbers(payloads)
    ungrounded = [num for num in claimed if num not in known]
    return len(ungrounded) == 0, ungrounded
