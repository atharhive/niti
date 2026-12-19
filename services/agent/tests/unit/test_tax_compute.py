"""Income-tax computation: hand-computed goldens + hypothesis invariants.

Every figure below was derived by hand from the slabs in
config/tax_rules/FY2025-26.yaml; the engine must reproduce it exactly.
Outputs are labelled draft-for-CA-review (ADR-0003).
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

import pytest
from hypothesis import given
from hypothesis import strategies as st

from niti.config import config_dir
from niti.tools.tax.compute import TaxInputs, compute_tax
from niti.tools.tax.rules import load_rules


@pytest.fixture(scope="module")
def rules():
    return load_rules(config_dir() / "tax_rules" / "FY2025-26.yaml")


def test_new_regime_14_25l_golden(rules) -> None:
    comp = compute_tax(TaxInputs(gross_salary=1_500_000), rules)
    new = comp.new
    assert new.taxable_income == 1_425_000
    assert new.slab_tax == 93_750  # 60,000 + 15% of 2.25L
    assert new.surcharge == 0
    assert new.cess == 3_750
    assert new.total_tax == 97_500


def test_old_regime_13l_with_80c_golden(rules) -> None:
    from niti.domain import Deductions

    comp = compute_tax(
        TaxInputs(gross_salary=1_500_000, deductions=Deductions(section_80c=150_000)), rules
    )
    old = comp.old
    assert old.taxable_income == 1_300_000
    assert old.slab_tax == 202_500  # 12,500 + 20% of 5L + 30% of 3L
    assert old.cess == 8_100
    assert old.total_tax == 210_600


def test_new_regime_rebate_makes_12l_zero(rules) -> None:
    comp = compute_tax(TaxInputs(gross_salary=1_275_000), rules)
    assert comp.new.taxable_income == 1_200_000
    assert comp.new.rebate == 60_000
    assert comp.new.total_tax == 0


def test_marginal_relief_just_above_12l(rules) -> None:
    comp = compute_tax(TaxInputs(gross_salary=1_310_000), rules)
    new = comp.new
    assert new.taxable_income == 1_235_000
    assert new.slab_tax == 65_250
    assert new.marginal_relief_applied is True
    assert new.tax_before_cess == 35_000  # capped at income above 12L
    assert new.cess == 1_400
    assert new.total_tax == 36_400


def test_no_relief_when_tax_below_excess(rules) -> None:
    comp = compute_tax(TaxInputs(gross_salary=1_350_000), rules)
    new = comp.new
    assert new.marginal_relief_applied is False
    assert new.total_tax == 74_100  # 71,250 + 4% cess


def test_surcharge_10pct_above_50l(rules) -> None:
    comp = compute_tax(TaxInputs(gross_salary=6_000_000), rules)
    new = comp.new
    assert new.slab_tax == 1_357_500
    assert new.surcharge == 135_750
    assert new.total_tax == 1_552_980


def test_surcharge_capped_at_25pct_new_regime(rules) -> None:
    comp = compute_tax(TaxInputs(gross_salary=30_075_000), rules)
    new = comp.new
    assert new.slab_tax == 8_580_000
    assert new.surcharge == 2_145_000  # 37% band capped at 25%
    assert new.total_tax == 11_154_000


def test_old_regime_rebate_zeroes_5l(rules) -> None:
    comp = compute_tax(TaxInputs(gross_salary=550_000), rules)
    assert comp.old.taxable_income == 500_000
    assert comp.old.total_tax == 0


def test_recommends_cheaper_regime(rules) -> None:
    from niti.domain import Deductions

    # 9L gross, large old-regime deductions: old still pays, new is free (rebate zone)
    comp = compute_tax(
        TaxInputs(
            gross_salary=900_000,
            deductions=Deductions(section_80c=150_000, section_80d=25_000),
        ),
        rules,
    )
    assert comp.old.total_tax == 49_400
    assert comp.new.total_tax == 0
    assert comp.recommended_regime == "new"

    # 15L gross, few deductions -> new regime wins
    comp2 = compute_tax(TaxInputs(gross_salary=1_500_000), rules)
    assert comp2.recommended_regime == "new"
    assert comp2.new.total_tax < comp2.old.total_tax


def test_recommender_tie_breaks_to_new() -> None:
    from niti.tools.tax.compute import _recommend

    assert _recommend(new_total=100, old_total=200) == "new"
    assert _recommend(new_total=300, old_total=200) == "old"
    assert _recommend(new_total=200, old_total=200) == "new"


def test_output_is_labelled_draft_for_ca_review(rules) -> None:
    comp = compute_tax(TaxInputs(gross_salary=1_000_000), rules)
    assert comp.draft_for_ca_review is True


@given(
    gross=st.integers(min_value=0, max_value=3_000_000),
    allowances=st.integers(min_value=0, max_value=200_000),
    perquisites=st.integers(min_value=0, max_value=100_000),
    other=st.integers(min_value=0, max_value=100_000),
)
def test_total_is_pre_tax_plus_4pct_cess(rules, gross, allowances, perquisites, other) -> None:
    comp = compute_tax(
        TaxInputs(
            gross_salary=gross,
            allowances_exempt=allowances,
            perquisites=perquisites,
            income_from_other_sources=other,
        ),
        rules,
    )
    for regime in (comp.new, comp.old):
        expected_cess = int(
            (Decimal(regime.tax_before_cess) * Decimal("0.04")).quantize(
                Decimal("1"), rounding=ROUND_HALF_UP
            )
        )
        assert regime.total_tax == regime.tax_before_cess + expected_cess
        assert regime.tax_payable_288b % 10 == 0


@given(
    gross=st.integers(min_value=75_000, max_value=1_275_000),
    allowances=st.integers(min_value=0, max_value=50_000),
)
def test_new_regime_is_free_at_or_below_12l(rules, gross, allowances) -> None:
    comp = compute_tax(TaxInputs(gross_salary=gross, allowances_exempt=allowances), rules)
    if comp.new.taxable_income <= 1_200_000:
        assert comp.new.total_tax == 0


@given(
    gross=st.integers(min_value=0, max_value=2_500_000),
    bump=st.integers(min_value=0, max_value=400_000),
    allowances=st.integers(min_value=0, max_value=100_000),
)
def test_tax_is_monotonic_in_gross_salary(rules, gross, bump, allowances) -> None:
    low = compute_tax(TaxInputs(gross_salary=gross, allowances_exempt=allowances), rules)
    high = compute_tax(TaxInputs(gross_salary=gross + bump, allowances_exempt=allowances), rules)
    assert high.new.total_tax >= low.new.total_tax
    assert high.old.total_tax >= low.old.total_tax
