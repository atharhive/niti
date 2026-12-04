"""Domain model behaviors: PAN/TAN/FY validation, whole-rupee money, JSON round-trip.

RED first: niti/domain.py does not exist yet.
"""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from niti.domain import (
    AISData,
    BankTxn,
    Form16Data,
    GroundTruth,
    Mismatch,
    Severity,
)


class TestForm16Validation:
    def test_rejects_invalid_pan(self, form16: Form16Data) -> None:
        bad = form16.model_dump()
        bad["employee_pan"] = "12345"
        with pytest.raises(ValidationError):
            Form16Data.model_validate(bad)

    def test_accepts_valid_pan(self, form16: Form16Data) -> None:
        assert Form16Data.model_validate(form16.model_dump()) == form16

    def test_rejects_invalid_tan(self, form16: Form16Data) -> None:
        bad = form16.model_dump()
        bad["employer_tan"] = "TOOSHORT"
        with pytest.raises(ValidationError):
            Form16Data.model_validate(bad)

    def test_rejects_wrong_financial_year_format(self, form16: Form16Data) -> None:
        bad = form16.model_dump()
        bad["financial_year"] = "2025/26"
        with pytest.raises(ValidationError):
            Form16Data.model_validate(bad)

    def test_rejects_nonconsecutive_financial_year(self, form16: Form16Data) -> None:
        bad = form16.model_dump()
        bad["financial_year"] = "2025-27"
        with pytest.raises(ValidationError):
            Form16Data.model_validate(bad)


class TestMoneyIsWholeRupees:
    def test_rejects_float_amounts(self, form16: Form16Data) -> None:
        bad = form16.model_dump()
        bad["gross_salary"] = 1_000.5
        with pytest.raises(ValidationError):
            Form16Data.model_validate(bad)

    def test_rejects_negative_amounts(self, form16: Form16Data) -> None:
        bad = form16.model_dump()
        bad["gross_salary"] = -1
        with pytest.raises(ValidationError):
            Form16Data.model_validate(bad)

    def test_bank_txn_rejects_float_credit(self, bank) -> None:
        bad = bank.transactions[0].model_dump()
        bad["credit"] = 12.75
        with pytest.raises(ValidationError):
            BankTxn.model_validate(bad)


class TestAISValidation:
    def test_rejects_invalid_pan(self, ais: AISData) -> None:
        bad = ais.model_dump()
        bad["pan"] = "not-a-pan"
        with pytest.raises(ValidationError):
            AISData.model_validate(bad)

    def test_rejects_negative_interest(self, ais: AISData) -> None:
        bad = ais.model_dump()
        bad["savings_interest"] = -100
        with pytest.raises(ValidationError):
            AISData.model_validate(bad)


class TestMismatch:
    def test_severity_is_a_closed_enum(self) -> None:
        assert Severity("major") is Severity.MAJOR
        with pytest.raises(ValueError):
            Severity("catastrophic")

    def test_difference_is_derived_not_stated(self) -> None:
        m = Mismatch(
            field="savings_interest",
            values={"ais": 14_200, "form16": 0},
            severity=Severity.MAJOR,
            likely_reason="Interest reported to AIS but not declared to employer",
        )
        assert m.difference == 14_200 - 0


class TestGroundTruthRoundTrip:
    def test_survives_json_serialization(self, ground_truth: GroundTruth) -> None:
        restored = GroundTruth.model_validate_json(ground_truth.model_dump_json())
        assert restored == ground_truth

    def test_holds_planted_mismatches(self, ground_truth: GroundTruth) -> None:
        assert ground_truth.planted_mismatches[0].field == "savings_interest"
        assert ground_truth.planted_mismatches[0].severity is Severity.MAJOR
