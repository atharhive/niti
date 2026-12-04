"""Shared fixtures for the Niti test suite.

Everything here is synthetic and obviously fake — the repo must never hold
real client data (see docs/ARCHITECTURE.md, "What is deliberately NOT here").
"""

from __future__ import annotations

from datetime import date

import pytest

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


@pytest.fixture
def form16() -> Form16Data:
    return Form16Data(
        employer_name="TEST Infosystems Pvt Ltd",
        employer_pan="TESTA1234A",
        employer_tan="TEST56789A",
        employee_name="TEST Alpha Sharma",
        employee_pan="TESTP0001X",
        financial_year="2025-26",
        gross_salary=1_240_000,
        allowances_exempt=60_000,
        perquisites=15_000,
        income_from_other_sources=0,
        deductions=Deductions(section_80c=150_000, section_80d=25_000),
        tds_deposited=42_000,
    )


@pytest.fixture
def ais() -> AISData:
    return AISData(
        pan="TESTP0001X",
        name="TEST Alpha Sharma",
        financial_year="2025-26",
        salary_income=1_240_000,
        savings_interest=14_200,
        fd_interest=0,
        dividends=0,
        tds_totals=42_000,
    )


@pytest.fixture
def bank() -> BankStatementData:
    txns = [
        BankTxn(
            date=date(2025, 4, 10),
            narration="SALARY CREDIT APR",
            ref="TXN001",
            credit=103_000,
            balance=310_000,
        ),
        BankTxn(
            date=date(2025, 7, 31),
            narration="INT.CREDIT Q1 SB-INT",
            ref="TXN002",
            credit=3_100,
            balance=418_000,
        ),
    ]
    return BankStatementData(
        bank_name="TEST Cooperative Bank",
        account_holder="TEST Alpha Sharma",
        account_number_masked="XXXXX8841",
        period_from=date(2025, 4, 1),
        period_to=date(2026, 3, 31),
        opening_balance=207_000,
        transactions=txns,
    )


@pytest.fixture
def ground_truth(form16: Form16Data, ais: AISData, bank: BankStatementData) -> GroundTruth:
    return GroundTruth(
        client=ClientProfile(
            client_id="client_01",
            name="TEST Alpha Sharma",
            pan="TESTP0001X",
            phone="+91-00000-00001",
            email="alpha.sharma@example.test",
        ),
        form16=form16,
        bank=bank,
        ais=ais,
        planted_mismatches=[
            PlantedMismatch(
                field="savings_interest",
                description="Savings interest in AIS but not declared to employer (Form 16)",
                severity="major",
            )
        ],
        emails=[
            EmailSpec(
                from_addr="accounts@testinfosystems.example",
                subject="Form 16 - FY 2025-26",
                body="Dear employee, please find attached your Form 16.",
                attachment_names=["Form16_TEST_Alpha_Sharma.pdf"],
            )
        ],
    )
