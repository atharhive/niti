"""Bank statement parser: header lines + multi-page table merging -> BankStatementData."""

from __future__ import annotations

import re
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from niti.domain import BankStatementData, BankTxn
from niti.formatting import parse_inr
from niti.tools.parsers import ParseError
from niti.tools.pdf import extract_tables, extract_text

_HEADER_SKIP = {"", "date", "txn date", "transaction date", "value date"}


def _search(text: str, field: str, pattern: str) -> str:
    match = re.search(pattern, text, flags=re.MULTILINE | re.IGNORECASE)
    if match is None:
        raise ParseError(field)
    return match.group(1)


def _money_cell(cell: str | None, field: str) -> int:
    if cell is None:
        return 0
    cleaned = cell.strip()
    if cleaned in {"", "-", "--", "0", "0.00"}:
        return 0
    for mark in ("₹", "Rs.", "Rs", "INR", "CR", "DR", "cr", "dr"):
        cleaned = cleaned.replace(mark, " ")
    cleaned = cleaned.replace(",", "").strip()
    if "." in cleaned:
        try:
            return int(Decimal(cleaned).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        except Exception as err:
            raise ParseError(field, f"bad money cell {cell!r}: {err}") from err
    try:
        return parse_inr(cleaned)
    except ValueError as err:
        raise ParseError(field, f"bad money cell {cell!r}: {err}") from err


def _date_cell(cell: str | None, field: str) -> date:
    if cell is None:
        raise ParseError(field, "missing date cell")
    raw = cell.strip()
    for fmt in ("%d/%m/%Y", "%d-%m-%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    raise ParseError(field, f"bad date cell {cell!r}")


def parse_bank_pdf(path: Path, *, password: str | None = None) -> BankStatementData:
    text = extract_text(path, password=password)

    period = re.search(
        r"Period:\s*(\d{2}[/-]\d{2}[/-]\d{4}) to (\d{2}[/-]\d{2}[/-]\d{4})",
        text,
        flags=re.MULTILINE | re.IGNORECASE,
    )
    if period is None:
        raise ParseError("Period")
    period_from = _date_cell(period.group(1), "Period from")
    period_to = _date_cell(period.group(2), "Period to")

    tables = extract_tables(path, password=password)
    if not tables:
        raise ParseError("Transactions", "no table found in statement")

    # Merge rows across ALL pages & ALL tables (skipping repeated headers)
    rows: list[list[str | None]] = []
    for table in tables:
        for row in table:
            if not row or row[0] is None:
                continue
            if row[0].strip().lower() in _HEADER_SKIP:
                continue
            rows.append(row)

    transactions: list[BankTxn] = []
    for row in rows:
        if len(row) < 6:
            raise ParseError("Transactions", f"short row: {row!r}")
        transactions.append(
            BankTxn(
                date=_date_cell(row[0], "Transaction date"),
                narration=(row[1] or "").strip() or raise_missing("Narration"),
                ref=(row[2] or "").strip(),
                debit=_money_cell(row[3], "Debit"),
                credit=_money_cell(row[4], "Credit"),
                balance=_money_cell(row[5], "Balance"),
            )
        )

    opening_raw = _search(
        text, "Opening Balance", r"Opening Balance:\s*(?:Rs\.?|INR|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)"
    )
    return BankStatementData(
        bank_name=_search(text, "Bank Name", r"Bank Name:\s*(.+)").strip(),
        account_holder=_search(text, "Account Holder", r"Account Holder:\s*(.+)").strip(),
        account_number_masked=_search(text, "Account Number", r"Account Number:\s*(\S+)"),
        period_from=period_from,
        period_to=period_to,
        opening_balance=_money_cell(opening_raw, "Opening Balance"),
        transactions=transactions,
    )


def raise_missing(field: str) -> str:
    raise ParseError(field, "empty cell")
