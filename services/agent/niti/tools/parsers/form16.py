"""Form 16 parser: labeled text -> Form16Data (Tier-1 exact + Tier-2 synonyms)."""

from __future__ import annotations

import re
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from niti.domain import Deductions, Form16Data
from niti.formatting import parse_inr
from niti.tools.parsers import ParseError
from niti.tools.pdf import extract_text

_PAN = r"[A-Z]{5}[0-9]{4}[A-Z]"
_TAN = r"[A-Z]{4}[0-9]{5}[A-Z]"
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


def parse_form16_text(text: str) -> Form16Data:
    return Form16Data(
        employer_name=_search_any(
            text,
            "Employer Name",
            [r"Employer Name:\s*(.+)", r"Name of the Deductor:\s*(.+)"],
        ).strip(),
        employer_pan=_search_any(
            text,
            "Employer PAN",
            [rf"Employer PAN:\s*({_PAN})", rf"PAN of the Deductor:\s*({_PAN})"],
        ).upper(),
        employer_tan=_search_any(
            text,
            "Employer TAN",
            [rf"Employer TAN:\s*({_TAN})", rf"TAN of the Deductor:\s*({_TAN})"],
        ).upper(),
        employee_name=_search_any(
            text,
            "Employee Name",
            [r"Employee Name:\s*(.+)", r"Name of the Employee:\s*(.+)"],
        ).strip(),
        employee_pan=_search_any(
            text,
            "Employee PAN",
            [rf"Employee PAN:\s*({_PAN})", rf"PAN of the Employee:\s*({_PAN})"],
        ).upper(),
        financial_year=_search_any(
            text,
            "Financial Year",
            [r"Financial Year:\s*(\d{4}-\d{2})", r"Period with the Employer.*?(\d{4}-\d{2})"],
        ),
        gross_salary=_money_any(
            text,
            "Gross Salary",
            [
                r"Gross Salary",
                r"Salary as per provisions contained in section 17\(1\)",
            ],
        ),
        allowances_exempt=_money_any(
            text,
            "Exempt Allowances",
            [r"Exempt Allowances", r"Allowances to the extent exempt under section 10"],
            default=0,
        ),
        perquisites=_money_any(
            text,
            "Perquisites",
            [r"Perquisites", r"Value of perquisites under section 17\(2\)"],
            default=0,
        ),
        income_from_other_sources=_money_any(
            text,
            "Income from Other Sources",
            [r"Income from Other Sources", r"Income under the head Other Sources"],
            default=0,
        ),
        deductions=Deductions(
            section_80c=_money_any(
                text, "Deduction 80C", [r"Deduction 80C", r"Section 80C"], default=0
            ),
            section_80ccd1b=_money_any(
                text,
                "Deduction 80CCD(1B)",
                [r"Deduction 80CCD\(1B\)", r"Section 80CCD\(1B\)"],
                default=0,
            ),
            section_80d=_money_any(
                text, "Deduction 80D", [r"Deduction 80D", r"Section 80D"], default=0
            ),
            section_80tta=_money_any(
                text, "Deduction 80TTA", [r"Deduction 80TTA", r"Section 80TTA"], default=0
            ),
        ),
        tds_deposited=_money_any(
            text,
            "TDS Deposited",
            [r"TDS Deposited", r"Total amount of tax deducted"],
        ),
    )


def parse_form16_pdf(path: Path, *, password: str | None = None) -> Form16Data:
    return parse_form16_text(extract_text(path, password=password))
