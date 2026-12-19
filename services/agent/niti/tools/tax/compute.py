"""Income-tax computation for FY2025-26 — pure Decimal functions over TaxRules.

Deterministic by decree (ADR-0004): no model calls, no binary floats anywhere
in the pipeline, explicit ``ROUND_HALF_UP`` quantization to the rupee at each
slab band, surcharge, and cess. Interpretation choices (marginal relief applied
before cess, declaration coverage order) are recorded in ADR-0003 and every
output is labelled draft-for-CA-review.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from niti.domain import Deductions, Money
from niti.tools.tax.rules import RegimeRule, Slab, TaxRules

RegimeName = Literal["new", "old"]
_RUPEE = Decimal("1")
_TEN = Decimal("10")
_ZERO = Decimal("0")


def round_rupee(value: Decimal) -> int:
    """Quantize a Decimal rupee figure to nearest whole rupee (ROUND_HALF_UP)."""
    return int(value.quantize(_RUPEE, rounding=ROUND_HALF_UP))


def round_section_288b(total_tax: int) -> int:
    """Section 288B rounding to the nearest multiple of Rs. 10 (HALF_UP)."""
    return int((Decimal(total_tax) / _TEN).quantize(_RUPEE, rounding=ROUND_HALF_UP) * _TEN)


class TaxInputs(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    gross_salary: Money
    allowances_exempt: Money = 0
    perquisites: Money = 0
    income_from_other_sources: Money = 0
    deductions: Deductions = Field(default_factory=Deductions)


class RegimeBreakdown(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    regime: RegimeName
    standard_deduction: int
    allowed_deductions: int
    taxable_income: int
    slab_tax: int
    surcharge: int
    rebate: int
    marginal_relief_applied: bool
    tax_before_cess: int
    cess: int
    total_tax: int
    tax_payable_288b: int = 0


class TaxComputation(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    draft_for_ca_review: bool = True
    assessment_year: str
    inputs: TaxInputs
    new: RegimeBreakdown
    old: RegimeBreakdown
    recommended_regime: RegimeName

    @property
    def recommended_total_tax(self) -> int:
        return self.new.total_tax if self.recommended_regime == "new" else self.old.total_tax


def _slab_tax(taxable: int, slabs: list[Slab]) -> int:
    tax = 0
    lower = 0
    for slab in slabs:
        upper = slab.up_to
        band = (taxable if upper is None else min(taxable, upper)) - lower
        if band > 0:
            tax += round_rupee(Decimal(band) * slab.rate)
        if upper is None or taxable <= upper:
            break
        lower = upper
    return tax


def _surcharge(taxable: int, slab_tax: int, rules: TaxRules, regime: RegimeName) -> int:
    rate = _ZERO
    for band in rules.surcharge.thresholds:
        if taxable > band.above:
            rate = band.rate
    if regime == "new":
        rate = min(rate, rules.surcharge.max_rate_new_regime)
    return round_rupee(Decimal(slab_tax) * rate)


def _allowed_deductions(deductions: Deductions, regime_rule: RegimeRule) -> int:
    total = 0
    for cap in regime_rule.deductions_allowed:
        value = int(getattr(deductions, f"section_{cap.id}", 0))
        total += value if cap.cap is None else min(value, cap.cap)
    return total


def _compute_regime(regime: RegimeName, inputs: TaxInputs, rules: TaxRules) -> RegimeBreakdown:
    rule = rules.regimes[regime]
    std = rule.standard_deduction_salaried
    salary_net = max(0, inputs.gross_salary - inputs.allowances_exempt - inputs.perquisites - std)
    allowed = _allowed_deductions(inputs.deductions, rule) if regime == "old" else 0
    taxable = max(0, salary_net + inputs.income_from_other_sources - allowed)

    slab_tax = _slab_tax(taxable, rule.slabs)
    surcharge = _surcharge(taxable, slab_tax, rules, regime)
    pre = slab_tax + surcharge

    rebate = 0
    if taxable <= rule.rebate_87a.income_limit:
        rebate = min(pre, rule.rebate_87a.max_rebate)
        pre -= rebate

    marginal_relief_applied = False
    if rule.rebate_87a.marginal_relief and taxable > rule.rebate_87a.income_limit:
        excess = taxable - rule.rebate_87a.income_limit
        if pre > excess:
            pre = excess
            marginal_relief_applied = True

    cess = round_rupee(Decimal(pre) * rules.cess.health_education)
    total_tax = pre + cess
    return RegimeBreakdown(
        regime=regime,
        standard_deduction=std,
        allowed_deductions=allowed,
        taxable_income=taxable,
        slab_tax=slab_tax,
        surcharge=surcharge,
        rebate=rebate,
        marginal_relief_applied=marginal_relief_applied,
        tax_before_cess=pre,
        cess=cess,
        total_tax=total_tax,
        tax_payable_288b=round_section_288b(total_tax),
    )


def _recommend(new_total: int, old_total: int) -> RegimeName:
    """Cheaper regime wins; ties go to new (simpler filing for salaried)."""
    return "new" if new_total <= old_total else "old"


def compute_tax(inputs: TaxInputs, rules: TaxRules) -> TaxComputation:
    """Compare old vs new regime for one salaried client. Pure Decimal math."""
    new = _compute_regime("new", inputs, rules)
    old = _compute_regime("old", inputs, rules)
    return TaxComputation(
        assessment_year=str(rules.meta.get("assessment_year", "")),
        inputs=inputs,
        new=new,
        old=old,
        recommended_regime=_recommend(new.total_tax, old.total_tax),
    )
