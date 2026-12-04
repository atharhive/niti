"""Bank statement parser: header lines + one table -> BankStatementData."""

from __future__ import annotations

import re
from datetime import date, datetime
from pathlib import Path

from niti.domain import BankStatementData, BankTxn
from niti.formatting import parse_inr
from niti.tools.parsers import ParseError
from niti.tools.pdf import extract_tables, extract_text


def _search(text: str, field: str, pattern: str) -> str:
    match = re.search(pattern, text, flags=re.MULTILINE)
    if match is None:
        raise ParseError(field)
    return match.group(1)


def _money_cell(cell: str | None, field: str) -> int:
    if cell is None or cell.strip() in {"", "-"}:
        return 0
    try:
        return parse_inr(cell.strip())
    except ValueError as err:
        raise ParseError(field, f"bad money cell {cell!r}: {err}") from err


def _date_cell(cell: str | None, field: str) -> date:
    if cell is None:
        raise ParseError(field, "missing date cell")
    try:
        return datetime.strptime(cell.strip(), "%d/%m/%Y").date()
    except ValueError as err:
        raise ParseError(field, f"bad date cell {cell!r}: {err}") from err


def parse_bank_pdf(path: Path) -> BankStatementData:
    text = extract_text(path)

    period = re.search(
        r"Period:\s*(\d{2}/\d{2}/\d{4}) to (\d{2}/\d{2}/\d{4})", text, flags=re.MULTILINE
    )
    if period is None:
        raise ParseError("Period")
    period_from = _date_cell(period.group(1), "Period from")
    period_to = _date_cell(period.group(2), "Period to")

    tables = extract_tables(path)
    if not tables:
        raise ParseError("Transactions", "no table found in statement")
    rows = [row for row in tables[0] if row and row[0] not in (None, "Date")]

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

    opening_raw = _search(text, "Opening Balance", r"Opening Balance:\s*Rs\.\s*([0-9,]+)")
    return BankStatementData(
        bank_name=_search(text, "Bank Name", r"Bank Name:\s*(.+)").strip(),
        account_holder=_search(text, "Account Holder", r"Account Holder:\s*(.+)").strip(),
        account_number_masked=_search(text, "Account Number", r"Account Number:\s*(\S+)"),
        period_from=period_from,
        period_to=period_to,
        opening_balance=parse_inr(opening_raw),
        transactions=transactions,
    )


def raise_missing(field: str) -> str:
    raise ParseError(field, "empty cell")
