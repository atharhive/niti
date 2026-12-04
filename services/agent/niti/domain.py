"""Typed domain models shared by the generator, parsers, reconcile and eval.

Rules that hold everywhere in this file:
- Money is whole rupees, non-negative, strictly ``int`` (ADR-0004: no fuzzy numbers).
- Identifiers (PAN, TAN) are validated, never free text.
- Models are frozen: parsed artifacts are immutable evidence.
"""

from __future__ import annotations

import re
from datetime import date
from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator, model_validator

Money = Annotated[StrictInt, Field(ge=0, description="Whole rupees, non-negative")]

PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
TAN_RE = re.compile(r"^[A-Z]{4}[0-9]{5}[A-Z]$")
FY_RE = re.compile(r"^([0-9]{4})-([0-9]{2})$")


def _validate_pan(value: str) -> str:
    if not PAN_RE.match(value):
        raise ValueError(f"invalid PAN: {value!r} (expected 5 letters, 4 digits, 1 letter)")
    return value


def _validate_tan(value: str) -> str:
    if not TAN_RE.match(value):
        raise ValueError(f"invalid TAN: {value!r} (expected 4 letters, 5 digits, 1 letter)")
    return value


def _validate_fy(value: str) -> str:
    match = FY_RE.match(value)
    if not match:
        raise ValueError(f"invalid financial year: {value!r} (expected YYYY-YY, e.g. 2025-26)")
    start, end = int(match.group(1)), int(match.group(2))
    if end != (start + 1) % 100:
        raise ValueError(f"financial year {value!r} is not consecutive")
    return value


class Severity(StrEnum):
    INFO = "info"
    MINOR = "minor"
    MAJOR = "major"


class Deductions(BaseModel):
    """Chapter VI-A deductions as reported in Form 16."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    section_80c: Money = 0
    section_80ccd1b: Money = 0
    section_80d: Money = 0
    section_80tta: Money = 0


class Form16Data(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    employer_name: str = Field(min_length=1)
    employer_pan: str
    employer_tan: str
    employee_name: str = Field(min_length=1)
    employee_pan: str
    financial_year: str
    gross_salary: Money
    allowances_exempt: Money
    perquisites: Money
    income_from_other_sources: Money
    deductions: Deductions
    tds_deposited: Money

    _pan_employer = field_validator("employer_pan")(_validate_pan)
    _pan_employee = field_validator("employee_pan")(_validate_pan)
    _tan = field_validator("employer_tan")(_validate_tan)
    _fy = field_validator("financial_year")(_validate_fy)

    @property
    def net_taxable_salary(self) -> int:
        """Gross salary less exempt allowances and perquisites (pre-deduction)."""
        return self.gross_salary - self.allowances_exempt - self.perquisites


class AISData(BaseModel):
    """Fields Niti uses from the Annual Information Statement."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    pan: str
    name: str = Field(min_length=1)
    financial_year: str
    salary_income: Money
    savings_interest: Money
    fd_interest: Money
    dividends: Money
    tds_totals: Money

    _pan = field_validator("pan")(_validate_pan)
    _fy = field_validator("financial_year")(_validate_fy)


class BankTxn(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    date: date
    narration: str = Field(min_length=1)
    ref: str
    debit: Money = 0
    credit: Money = 0
    balance: Money

    @model_validator(mode="after")
    def _exactly_one_side(self) -> BankTxn:
        if self.debit and self.credit:
            raise ValueError("a transaction cannot be both a debit and a credit")
        if not self.debit and not self.credit:
            raise ValueError("a transaction must have a debit or a credit amount")
        return self


class BankStatementData(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    bank_name: str = Field(min_length=1)
    account_holder: str = Field(min_length=1)
    account_number_masked: str = Field(min_length=4)
    period_from: date
    period_to: date
    opening_balance: Money
    transactions: list[BankTxn]

    @model_validator(mode="after")
    def _period_ordered(self) -> BankStatementData:
        if self.period_from >= self.period_to:
            raise ValueError("statement period_from must be before period_to")
        return self


class ClientProfile(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    client_id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    pan: str
    phone: str
    email: str

    _pan = field_validator("pan")(_validate_pan)


class EmailSpec(BaseModel):
    """A synthetic sample email (Maildir writer turns this into a message)."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    from_addr: str
    subject: str
    body: str
    attachment_names: list[str] = Field(default_factory=list)


class PlantedMismatch(BaseModel):
    """Ground truth: a mismatch the generator deliberately planted."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    field: str
    description: str
    severity: Severity


class Mismatch(BaseModel):
    """A discrepancy found by tax.reconcile between two or more sources."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    field: str
    values: dict[str, Money]
    severity: Severity
    likely_reason: str

    @property
    def difference(self) -> int:
        return max(self.values.values()) - min(self.values.values())


class GroundTruth(BaseModel):
    """Everything the generator knows about one synthetic client.

    The eval harness scores parsers and reconciliation against this file.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    client: ClientProfile
    form16: Form16Data
    bank: BankStatementData
    ais: AISData
    planted_mismatches: list[PlantedMismatch] = Field(default_factory=list)
    emails: list[EmailSpec] = Field(default_factory=list)
