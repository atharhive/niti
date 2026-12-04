"""Indian number formatting: lakh/crore grouping in both directions.

Pure functions, used by renderers, parsers, Excel output and mirrored in the
frontend (apps/desktop/src/lib/format.ts). Amounts are whole rupees.
"""

from __future__ import annotations

_CURRENCY_MARKS = ("₹", "Rs.", "Rs", "INR", "re.", "Re")


def format_inr(amount: int) -> str:
    """Group an amount Indian-style: last 3 digits, then groups of 2."""
    if amount < 0:
        raise ValueError("money amounts are non-negative")
    digits = str(amount)
    if len(digits) <= 3:
        return digits
    head, tail = digits[:-3], digits[-3:]
    groups: list[str] = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return ",".join([*groups, tail])


def parse_inr(text: str) -> int:
    """Parse a rupee figure from document text, Indian or plain grouping."""
    cleaned = text.strip()
    for mark in _CURRENCY_MARKS:
        cleaned = cleaned.replace(mark, " ")
    cleaned = cleaned.replace(",", "").strip()
    if not cleaned.isdigit():
        raise ValueError(f"not a rupee amount: {text!r}")
    return int(cleaned)
