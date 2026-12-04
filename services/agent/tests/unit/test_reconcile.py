"""Reconciliation: pure comparison of Form 16, AIS and bank statement.

The eval scores detection against the generator's planted mismatches, so
reconcile must find EXACTLY the planted fields per client and nothing else.
"""

from __future__ import annotations

import pytest

from niti.domain import Severity
from niti.synth.spec import build_batch, build_client
from niti.tools.tax.reconcile import bank_interest_total, reconcile


@pytest.fixture(scope="module")
def batch():
    return {gt.client.client_id: gt for gt in build_batch(seed=2026, count=20)}


def test_clean_client_has_no_mismatches(batch) -> None:
    gt = batch["client_02"]
    assert reconcile(gt.form16, gt.ais, gt.bank) == []


def test_demo_client_sharma_flags_savings_interest(batch) -> None:
    """The brief's demo mismatch: Rs 14,200 in AIS, not declared in Form 16."""
    gt = batch["client_01"]
    mismatches = reconcile(gt.form16, gt.ais, gt.bank)
    assert len(mismatches) == 1
    m = mismatches[0]
    assert m.field == "savings_interest"
    assert m.severity is Severity.MAJOR
    assert m.values == {"ais": 14_200, "form16": 0}
    assert m.difference == 14_200


def test_tds_mismatch_flags_minor(batch) -> None:
    gt = batch["client_05"]
    mismatches = reconcile(gt.form16, gt.ais, gt.bank)
    assert [m.field for m in mismatches] == ["tds_totals"]
    assert mismatches[0].severity is Severity.MINOR


def test_salary_mismatch_flags_major(batch) -> None:
    gt = batch["client_09"]
    mismatches = reconcile(gt.form16, gt.ais, gt.bank)
    assert [m.field for m in mismatches] == ["salary_income"]
    assert mismatches[0].severity is Severity.MAJOR


def test_bank_understatement_flags_against_bank(batch) -> None:
    gt = batch["client_13"]
    mismatches = reconcile(gt.form16, gt.ais, gt.bank)
    assert [m.field for m in mismatches] == ["savings_interest"]
    m = mismatches[0]
    assert m.severity is Severity.MINOR
    assert m.values == {"ais": gt.ais.savings_interest, "bank": bank_interest_total(gt.bank)}
    assert m.difference == 3_000


def test_fd_interest_missing_flags_fd_only(batch) -> None:
    gt = batch["client_17"]
    mismatches = reconcile(gt.form16, gt.ais, gt.bank)
    assert [m.field for m in mismatches] == ["fd_interest"]
    assert mismatches[0].severity is Severity.MINOR


def test_detection_is_exact_across_all_20_clients(batch) -> None:
    """Eval-grade property: planted fields found, nothing else flagged."""
    for gt in batch.values():
        found = {m.field for m in reconcile(gt.form16, gt.ais, gt.bank)}
        planted = {pm.field for pm in gt.planted_mismatches}
        assert found == planted, gt.client.client_id


def test_bank_interest_total_sums_int_credits_only() -> None:
    gt = build_client(index=2, seed=2026)
    total = bank_interest_total(gt.bank)
    assert total == sum(t.credit for t in gt.bank.transactions if "INT" in t.narration.upper())
    assert total > 0
