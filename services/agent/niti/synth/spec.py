"""Deterministic synthetic client specs (GroundTruth builders).

TDS figures are plausible, not legally exact — the eval never scores TDS
legality, only extraction accuracy and reconciliation (see module docs).
Planted mismatches are decided per client index, never per seed, so the demo
client (index 1, TEST Alpha Sharma) is stable across every seed.
"""

from __future__ import annotations

import hashlib
import random
from collections.abc import Sequence
from datetime import date

from niti.domain import (
    AISData,
    BankStatementData,
    BankTxn,
    ClientProfile,
    Deductions,
    EmailSpec,
    Form16Data,
    GroundTruth,
    PlantedMismatch,
)

PAN_FAKE_MARKER = "TEST"

FIRST_NAMES = [
    "Alpha",
    "Bharat",
    "Chandan",
    "Devika",
    "Esha",
    "Farhan",
    "Gita",
    "Harsh",
    "Ishaan",
    "Jaya",
    "Kabir",
    "Lakshmi",
    "Manav",
    "Nisha",
    "Om",
    "Priya",
    "Qadir",
    "Rohini",
    "Suraj",
    "Tanvi",
]
LAST_NAMES = [
    "Sharma",
    "Verma",
    "Iyer",
    "Patel",
    "Reddy",
    "Nair",
    "Mehta",
    "Gupta",
    "Singh",
    "Bose",
    "Kulkarni",
    "Joshi",
    "Desai",
    "Rao",
    "Menon",
    "Chopra",
    "Bhatt",
    "Dutta",
    "Pillai",
    "Shah",
]

EMPLOYERS: Sequence[tuple[str, str, str]] = [
    ("TEST Infosystems Pvt Ltd", "TESTA1234A", "TEST56789A"),
    ("TEST Industries Ltd", "TESTB2345B", "TEST67890B"),
    ("TEST Analytics LLP", "TESTC3456C", "TEST78901C"),
    ("TEST Exports Pvt Ltd", "TESTD4567D", "TEST89012D"),
]

FY = "2025-26"
MONTHS = [
    (2025, 4),
    (2025, 5),
    (2025, 6),
    (2025, 7),
    (2025, 8),
    (2025, 9),
    (2025, 10),
    (2025, 11),
    (2025, 12),
    (2026, 1),
    (2026, 2),
    (2026, 3),
]
INTEREST_QUARTER_ENDS = [
    date(2025, 6, 30),
    date(2025, 9, 30),
    date(2025, 12, 31),
    date(2026, 3, 31),
]

# index -> planted field; fixed by design, independent of seed
PLANTED_FIELDS = {
    1: "savings_interest",
    5: "tds_totals",
    9: "salary_income",
    13: "savings_interest",
    17: "fd_interest",
}

DEMO_SAVINGS_INTEREST = 14_200  # the brief's demo figure for TEST Alpha Sharma


def build_batch(seed: int, count: int = 20) -> list[GroundTruth]:
    if count > len(FIRST_NAMES):
        raise ValueError(f"at most {len(FIRST_NAMES)} clients supported, asked for {count}")
    return [build_client(index=i, seed=seed) for i in range(1, count + 1)]


def build_client(index: int, seed: int) -> GroundTruth:
    if not 1 <= index <= len(FIRST_NAMES):
        raise ValueError(f"index must be 1..{len(FIRST_NAMES)}")
    rng = random.Random(f"niti:{seed}:{index}")
    i = index - 1

    first, last = FIRST_NAMES[i], LAST_NAMES[i]
    name = f"TEST {first} {last}"
    pan = f"{PAN_FAKE_MARKER}P{index:04d}X"
    employer_name, employer_pan, employer_tan = EMPLOYERS[i % len(EMPLOYERS)]

    planted = PLANTED_FIELDS.get(index, "")
    gross_salary = rng.randrange(600, 2501) * 1_000
    if planted == "tds_totals":
        # guarantee a non-zero TDS so the planted difference is real for any seed
        gross_salary = max(gross_salary, 1_400_000)
    allowances_exempt = rng.randrange(20, 81) * 5_000
    perquisites = rng.randrange(0, 31) * 5_000
    net_salary = gross_salary - allowances_exempt - perquisites
    tds = max(0, round((net_salary - 800_000) * 0.1 / 500) * 500)

    savings_interest = DEMO_SAVINGS_INTEREST if index == 1 else rng.randrange(4, 51) * 400
    if index == 13:
        savings_interest = 18_000  # fixed so the planted understatement stays positive
    fd_interest = rng.randrange(30, 61) * 500 if planted == "fd_interest" else 0

    # AIS mirrors Form 16 except where a mismatch is planted.
    ais_salary = gross_salary
    ais_tds = tds
    income_other = savings_interest + fd_interest  # employer was told, by default
    bank_interest_shortfall = 0

    if planted == "savings_interest" and index == 1:
        income_other = 0  # AIS knows the interest; the employer (Form 16) does not
    elif planted == "tds_totals":
        ais_tds = max(0, tds - 3_500)
    elif planted == "salary_income":
        ais_salary = gross_salary + 25_000
    elif planted == "savings_interest" and index == 13:
        bank_interest_shortfall = 3_000  # bank credits less than AIS reports
    elif planted == "fd_interest":
        income_other = savings_interest  # savings declared; the FD interest never was

    form16 = Form16Data(
        employer_name=employer_name,
        employer_pan=employer_pan,
        employer_tan=employer_tan,
        employee_name=name,
        employee_pan=pan,
        financial_year=FY,
        gross_salary=gross_salary,
        allowances_exempt=allowances_exempt,
        perquisites=perquisites,
        income_from_other_sources=income_other,
        deductions=Deductions(
            section_80c=rng.randrange(30, 151) * 10_000,
            section_80d=rng.choice([0, 25_000]),
        ),
        tds_deposited=tds,
    )

    ais = AISData(
        pan=pan,
        name=name,
        financial_year=FY,
        salary_income=ais_salary,
        savings_interest=savings_interest,
        fd_interest=fd_interest,
        dividends=0,
        tds_totals=ais_tds,
    )

    bank = _build_bank(rng, name, gross_salary, savings_interest, bank_interest_shortfall)

    planted_mismatches = _planted_for(index, planted)

    emails = [
        EmailSpec(
            from_addr=f"accounts@{employer_name.split()[1].lower()}.example",
            subject=f"Form 16 - FY {FY}",
            body=f"Dear {first}, please find attached your Form 16 for FY {FY}.",
            attachment_names=[f"Form16_{name.replace(' ', '_')}.pdf"],
        ),
        EmailSpec(
            from_addr=f"statements@{bank.bank_name.split()[1].lower()}.example",
            subject=f"Account statement FY {FY}",
            body=f"Dear {first}, your account statement is attached.",
            attachment_names=[f"Bank_{name.replace(' ', '_')}.pdf"],
        ),
        EmailSpec(
            from_addr="ais@incometax.example",
            subject=f"AIS download - FY {FY}",
            body=f"Your Annual Information Statement for FY {FY} is attached.",
            attachment_names=[f"AIS_{name.replace(' ', '_')}.pdf"],
        ),
    ]

    return GroundTruth(
        client=ClientProfile(
            client_id=f"client_{index:02d}",
            name=name,
            pan=pan,
            phone=f"+91-90000-{index:05d}",
            email=f"{first.lower()}.{last.lower()}@example.test",
        ),
        form16=form16,
        bank=bank,
        ais=ais,
        planted_mismatches=planted_mismatches,
        emails=emails,
    )


def _masked_account(holder: str) -> str:
    # Never hash() — string hashing is randomized per process (PYTHONHASHSEED).
    digest = hashlib.sha1(holder.encode()).hexdigest()
    return f"XXXXX{8000 + (int(digest[:4], 16) % 999):04d}"


def _build_bank(
    rng: random.Random, holder: str, gross_salary: int, savings_interest: int, shortfall: int
) -> BankStatementData:
    opening = rng.randrange(50, 401) * 5_000
    rent = rng.randrange(15, 26) * 1_000
    monthly_salary = round(gross_salary / 12)

    entries: list[tuple[date, str, int, int]] = []  # (date, narration, debit, credit)
    for year, month in MONTHS:
        entries.append(
            (date(year, month, 10), f"SALARY CREDIT {month:02d}/{year}", 0, monthly_salary)
        )
        entries.append((date(year, month, 5), "RENT AUTO DEBIT", rent, 0))
    base_q = savings_interest // 4
    last_q = savings_interest - 3 * base_q
    if shortfall:
        last_q = max(0, last_q - shortfall)
    quarter_credits = [base_q, base_q, base_q, last_q]
    for q_end, credit in zip(INTEREST_QUARTER_ENDS, quarter_credits, strict=True):
        if credit > 0:
            entries.append((q_end, "INT.CREDIT SB-INTEREST", 0, credit))
    entries.sort(key=lambda e: e[0])

    transactions: list[BankTxn] = []
    running = opening
    for n, (when, narration, debit, credit) in enumerate(entries, start=1):
        running += credit - debit
        transactions.append(
            BankTxn(
                date=when,
                narration=narration,
                ref=f"TXN{n:03d}",
                debit=debit,
                credit=credit,
                balance=running,
            )
        )
    return BankStatementData(
        bank_name="TEST Cooperative Bank",
        account_holder=holder,
        account_number_masked=_masked_account(holder),
        period_from=date(2025, 4, 1),
        period_to=date(2026, 3, 31),
        opening_balance=opening,
        transactions=transactions,
    )


def _planted_for(index: int, planted: str) -> list[PlantedMismatch]:
    reasons = {
        "savings_interest": (
            "Interest reported to the AIS was not declared to the employer (missing in Form 16)"
            if index == 1
            else "Bank statement credits less savings interest than the AIS reports"
        ),
        "tds_totals": "TDS deposited per Form 16 does not match the AIS/26AS totals",
        "salary_income": "Salary reported to the AIS exceeds the Form 16 gross salary",
        "fd_interest": "FD interest visible in the AIS was never declared as other income",
    }
    severities = {
        "savings_interest": "major",
        "salary_income": "major",
        "tds_totals": "minor",
        "fd_interest": "minor",
    }
    if not planted:
        return []
    return [
        PlantedMismatch(
            field=planted,
            description=reasons[planted],
            severity=severities[planted],
        )
    ]
