"""Document parsers: raw PDF text -> typed domain models.

Regex-first (deterministic); an LLM fallback whose output is validated against
the same schemas arrives with the agent loop (see docs/ARCHITECTURE.md).
"""

from __future__ import annotations


class ParseError(ValueError):
    """Raised when a document is missing a field Niti needs, naming the field."""

    def __init__(self, field: str, detail: str = "") -> None:
        self.field = field
        super().__init__(f"could not parse {field!r}" + (f": {detail}" if detail else ""))
