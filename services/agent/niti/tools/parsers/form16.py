"""Form 16 parser: labeled text -> Form16Data (regex-first, deterministic)."""

from __future__ import annotations

import re
from pathlib import Path

from niti.domain import Deductions, Form16Data
from niti.formatting import parse_inr
from niti.tools.parsers import ParseError
from niti.tools.pdf import extract_text

_PAN = r"[A-Z]{5}[0-9]{4}[A-Z]"
_TAN = r"[A-Z]{4}[0-9]{5}[A-Z]"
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


def parse_form16_text(text: str) -> Form16Data:
    return Form16Data(
        employer_name=_search(text, "Employer Name", r"Employer Name:\s*(.+)").strip(),
        employer_pan=_search(text, "Employer PAN", rf"Employer PAN:\s*({_PAN})"),
        employer_tan=_search(text, "Employer TAN", rf"Employer TAN:\s*({_TAN})"),
        employee_name=_search(text, "Employee Name", r"Employee Name:\s*(.+)").strip(),
        employee_pan=_search(text, "Employee PAN", rf"Employee PAN:\s*({_PAN})"),
        financial_year=_search(text, "Financial Year", r"Financial Year:\s*(\d{4}-\d{2})"),
        gross_salary=_money(text, "Gross Salary", "Gross Salary"),
        allowances_exempt=_money(text, "Exempt Allowances", "Exempt Allowances"),
        perquisites=_money(text, "Perquisites", "Perquisites"),
        income_from_other_sources=_money(
            text, "Income from Other Sources", "Income from Other Sources"
        ),
        deductions=Deductions(
            section_80c=_money(text, "Deduction 80C", r"Deduction 80C"),
            section_80ccd1b=_money(text, "Deduction 80CCD(1B)", r"Deduction 80CCD\(1B\)"),
            section_80d=_money(text, "Deduction 80D", r"Deduction 80D"),
            section_80tta=_money(text, "Deduction 80TTA", r"Deduction 80TTA"),
        ),
        tds_deposited=_money(text, "TDS Deposited", "TDS Deposited"),
    )


def parse_form16_pdf(path: Path) -> Form16Data:
    return parse_form16_text(extract_text(path))
