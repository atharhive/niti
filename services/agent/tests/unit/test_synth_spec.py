"""Synthetic client spec generation: determinism, planted mismatches, consistency.

The generator is the source of truth for the eval harness, so its invariants
are tested hard here (RED first: niti/synth/spec.py does not exist yet).
"""

from __future__ import annotations

import re

from niti.domain import GroundTruth
from niti.synth.spec import PAN_FAKE_MARKER, build_batch, build_client


def test_same_seed_same_clients() -> None:
    a = build_batch(seed=2026, count=5)
    b = build_batch(seed=2026, count=5)
    assert a == b


def test_different_seed_different_clients() -> None:
    a = build_batch(seed=2026, count=5)
    b = build_batch(seed=777, count=5)
    assert a != b


def test_client_ids_unique_and_ordered() -> None:
    batch = build_batch(seed=2026, count=20)
    ids = [gt.client.client_id for gt in batch]
    assert ids == [f"client_{i:02d}" for i in range(1, 21)]
    assert len(set(ids)) == 20


def test_every_pan_is_obviously_fake() -> None:
    batch = build_batch(seed=2026, count=20)
    for gt in batch:
        assert PAN_FAKE_MARKER in gt.client.pan
        assert re.match(r"^[A-Z]{5}[0-9]{4}[A-Z]$", gt.client.pan)
        assert "TEST" in gt.form16.employer_name


def test_demo_client_sharma_has_the_briefs_mismatch() -> None:
    """Client 01 is the demo client: Rs 14,200 savings interest in AIS, absent in Form 16."""
    sharma = build_client(index=1, seed=2026)
    assert sharma.client.name == "TEST Alpha Sharma"
    assert sharma.ais.savings_interest == 14_200
    assert sharma.form16.income_from_other_sources == 0
    assert [pm.field for pm in sharma.planted_mismatches] == ["savings_interest"]
    assert sharma.planted_mismatches[0].severity.value == "major"


def test_exactly_five_planted_mismatches_with_expected_fields() -> None:
    batch = build_batch(seed=2026, count=20)
    planted = {
        gt.client.client_id: [pm.field for pm in gt.planted_mismatches]
        for gt in batch
        if gt.planted_mismatches
    }
    assert planted == {
        "client_01": ["savings_interest"],
        "client_05": ["tds_totals"],
        "client_09": ["salary_income"],
        "client_13": ["savings_interest"],
        "client_17": ["fd_interest"],
    }


def test_non_planted_clients_are_internally_consistent() -> None:
    """Reconcile must come back clean on clients without planted mismatches."""
    batch = build_batch(seed=2026, count=20)
    planted_ids = {"client_01", "client_05", "client_09", "client_13", "client_17"}
    for gt in batch:
        if gt.client.client_id in planted_ids:
            continue
        assert gt.ais.salary_income == gt.form16.gross_salary
        assert gt.ais.tds_totals == gt.form16.tds_deposited
        assert gt.ais.savings_interest == _bank_interest_total(gt)
        assert gt.form16.income_from_other_sources == gt.ais.savings_interest + gt.ais.fd_interest


def test_bank_balances_form_a_consistent_chain() -> None:
    batch = build_batch(seed=2026, count=20)
    for gt in batch:
        running = gt.bank.opening_balance
        for txn in gt.bank.transactions:
            running += txn.credit - txn.debit
            assert running == txn.balance


def test_salary_band_is_plausible() -> None:
    batch = build_batch(seed=2026, count=20)
    for gt in batch:
        assert 600_000 <= gt.form16.gross_salary <= 2_500_000


def test_planted_tds_mismatch_is_a_real_difference() -> None:
    gt = build_client(index=5, seed=2026)
    assert gt.ais.tds_totals != gt.form16.tds_deposited
    assert abs(gt.ais.tds_totals - gt.form16.tds_deposited) >= 500


def test_planted_salary_mismatch_is_a_real_difference() -> None:
    gt = build_client(index=9, seed=2026)
    assert gt.ais.salary_income != gt.form16.gross_salary


def test_planted_interest_mismatch_bank_understates_ais() -> None:
    gt = build_client(index=13, seed=2026)
    assert _bank_interest_total(gt) < gt.ais.savings_interest


def test_planted_fd_interest_missing_from_form16() -> None:
    gt = build_client(index=17, seed=2026)
    assert gt.ais.fd_interest > 0
    # savings interest IS declared; only the FD interest is missing
    assert gt.form16.income_from_other_sources == gt.ais.savings_interest


def _bank_interest_total(gt: GroundTruth) -> int:
    return sum(t.credit for t in gt.bank.transactions if "INT" in t.narration.upper())
