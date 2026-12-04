"""Reconciliation across Form 16, AIS and the bank statement. Pure Python.

Rules (deterministic, ordered):
1. salary_income: AIS salary vs Form 16 gross salary.
2. tds_totals: AIS TDS vs Form 16 TDS.
3. savings_interest (bank): AIS savings interest vs interest credits in the bank statement.
4. Declaration coverage: Form 16 "other sources" covers AIS components in a
   fixed order (savings, then FD, then dividends); any component not fully
   covered is flagged as undeclared income.
"""

from __future__ import annotations

from niti.domain import AISData, BankStatementData, Form16Data, Mismatch, Severity

_DECLARATION_ORDER: list[tuple[str, str]] = [
    (
        "savings_interest",
        "Interest reported to the AIS was not declared to the employer (missing in Form 16)",
    ),
    ("fd_interest", "FD interest visible in the AIS was never declared as other income"),
    ("dividends", "Dividends visible in the AIS were never declared as other income"),
]


def bank_interest_total(bank: BankStatementData) -> int:
    """Sum of interest credit rows in the statement (narration carries INT)."""
    return sum(t.credit for t in bank.transactions if "INT" in t.narration.upper())


def reconcile(form16: Form16Data, ais: AISData, bank: BankStatementData) -> list[Mismatch]:
    mismatches: list[Mismatch] = []

    if ais.salary_income != form16.gross_salary:
        mismatches.append(
            Mismatch(
                field="salary_income",
                values={"ais": ais.salary_income, "form16": form16.gross_salary},
                severity=Severity.MAJOR,
                likely_reason="Salary reported to the AIS does not match the Form 16 gross salary",
            )
        )

    if ais.tds_totals != form16.tds_deposited:
        mismatches.append(
            Mismatch(
                field="tds_totals",
                values={"ais": ais.tds_totals, "form16": form16.tds_deposited},
                severity=Severity.MINOR,
                likely_reason="TDS deposited per Form 16 does not match the AIS/26AS totals",
            )
        )

    interest = bank_interest_total(bank)
    if ais.savings_interest != interest:
        reason = "Bank statement interest credits differ from the AIS savings interest"
        mismatches.append(
            Mismatch(
                field="savings_interest",
                values={"ais": ais.savings_interest, "bank": interest},
                severity=Severity.MINOR,
                likely_reason=reason,
            )
        )

    remaining = form16.income_from_other_sources
    for field, reason in _DECLARATION_ORDER:
        value = getattr(ais, field)
        covered = min(value, remaining)
        remaining -= covered
        if value > 0 and covered < value:
            mismatches.append(
                Mismatch(
                    field=field,
                    values={"ais": value, "form16": covered},
                    severity=Severity.MAJOR if field == "savings_interest" else Severity.MINOR,
                    likely_reason=reason,
                )
            )

    return mismatches
