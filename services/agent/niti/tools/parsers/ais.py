"""AIS parser: labeled text -> AISData (Tier-1 exact + Tier-2 ITD synonyms)."""

from __future__ import annotations

import re
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from niti.domain import AISData
from niti.formatting import parse_inr
from niti.tools.parsers import ParseError
from niti.tools.pdf import extract_text

_PAN = r"[A-Z]{5}[0-9]{4}[A-Z]"
_MONEY = r"(?:Rs\.?|INR|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)"


def _parse_money_str(raw: str, field: str) -> int:
    cleaned = raw.replace(",", "").strip()
    if "." in cleaned:
        try:
            return int(Decimal(cleaned).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        except Exception as err:
            raise ParseError(field, str(err)) from err
    try:
        return parse_inr(raw)
    except ValueError as err:
        raise ParseError(field, str(err)) from err


def _search_any(text: str, field: str, patterns: list[str]) -> str:
    for pattern in patterns:
        match = re.search(pattern, text, flags=re.MULTILINE | re.IGNORECASE)
        if match is not None:
            return match.group(1)
    raise ParseError(field)


def _money_any(text: str, field: str, labels: list[str], *, default: int | None = None) -> int:
    for label in labels:
        match = re.search(rf"{label}[:\s]*{_MONEY}", text, flags=re.MULTILINE | re.IGNORECASE)
        if match is not None:
            return _parse_money_str(match.group(1), field)
    if default is not None:
        return default
    raise ParseError(field)


def parse_ais_text(text: str) -> AISData:
    return AISData(
        pan=_search_any(
            text, "PAN", [rf"PAN:\s*({_PAN})", rf"Permanent Account Number:\s*({_PAN})"]
        ).upper(),
        name=_search_any(text, "Name", [r"Name:\s*(.+)", r"Name of Assessee:\s*(.+)"]).strip(),
        financial_year=_search_any(
            text, "Financial Year", [r"Financial Year:\s*(\d{4}-\d{2})", r"FY:\s*(\d{4}-\d{2})"]
        ),
        salary_income=_money_any(
            text,
            "Salary Income",
            [r"Salary Income \(as reported\)", r"Gross Salary \(TDS-192\)", r"Salary Income"],
        ),
        savings_interest=_money_any(
            text,
            "Savings Bank Interest",
            [r"Savings Bank Interest", r"Interest from Savings Bank"],
            default=0,
        ),
        fd_interest=_money_any(
            text,
            "Fixed Deposit Interest",
            [r"Fixed Deposit Interest", r"Interest from Deposit"],
            default=0,
        ),
        dividends=_money_any(text, "Dividends", [r"Dividends", r"Dividend Income"], default=0),
        tds_totals=_money_any(
            text, "Total TDS/TCS", [r"Total TDS/TCS", r"Total Tax Deducted"], default=0
        ),
    )


def parse_ais_pdf(path: Path, *, password: str | None = None) -> AISData:
    return parse_ais_text(extract_text(path, password=password))
