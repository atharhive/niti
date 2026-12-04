"""AIS parser: labeled text -> AISData (regex-first, deterministic)."""

from __future__ import annotations

import re
from pathlib import Path

from niti.domain import AISData
from niti.formatting import parse_inr
from niti.tools.parsers import ParseError
from niti.tools.pdf import extract_text

_PAN = r"[A-Z]{5}[0-9]{4}[A-Z]"
_MONEY = r"Rs\.\s*([0-9,]+)"


def _search(text: str, field: str, pattern: str) -> str:
    match = re.search(pattern, text, flags=re.MULTILINE)
    if match is None:
        raise ParseError(field)
    return match.group(1)


def _money(text: str, field: str, label: str) -> int:
    raw = _search(text, field, rf"{label}:\s*{_MONEY}")
    try:
        return parse_inr(raw)
    except ValueError as err:
        raise ParseError(field, str(err)) from err


def parse_ais_text(text: str) -> AISData:
    return AISData(
        pan=_search(text, "PAN", rf"PAN:\s*({_PAN})"),
        name=_search(text, "Name", r"Name:\s*(.+)").strip(),
        financial_year=_search(text, "Financial Year", r"Financial Year:\s*(\d{4}-\d{2})"),
        salary_income=_money(text, "Salary Income", r"Salary Income \(as reported\)"),
        savings_interest=_money(text, "Savings Bank Interest", "Savings Bank Interest"),
        fd_interest=_money(text, "Fixed Deposit Interest", "Fixed Deposit Interest"),
        dividends=_money(text, "Dividends", "Dividends"),
        tds_totals=_money(text, "Total TDS/TCS", r"Total TDS/TCS"),
    )


def parse_ais_pdf(path: Path) -> AISData:
    return parse_ais_text(extract_text(path))
