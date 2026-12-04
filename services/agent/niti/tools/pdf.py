"""PDF text extraction (pdfplumber, pure Python — safe on the CI box)."""

from __future__ import annotations

from pathlib import Path

import pdfplumber


def extract_text(path: Path) -> str:
    with pdfplumber.open(path) as pdf:
        return "\n".join(page.extract_text() or "" for page in pdf.pages)


def extract_tables(path: Path) -> list[list[list[str | None]]]:
    with pdfplumber.open(path) as pdf:
        tables: list[list[list[str | None]]] = []
        for page in pdf.pages:
            tables.extend(page.extract_tables())
        return tables
