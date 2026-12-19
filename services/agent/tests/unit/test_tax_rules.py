"""FY2025-26 rules file loads into typed models and rejects malformed rule sets."""

from __future__ import annotations

from decimal import Decimal
from pathlib import Path

import pytest
from pydantic import ValidationError

from niti.config import config_dir
from niti.tools.tax.rules import TaxRules, load_rules

RULES_PATH = config_dir() / "tax_rules" / "FY2025-26.yaml"


def test_loads_real_rules_file() -> None:
    rules = load_rules(RULES_PATH)
    assert set(rules.regimes) == {"new", "old"}

    new = rules.regimes["new"]
    assert new.slab_rates == [
        Decimal("0.0"),
        Decimal("0.05"),
        Decimal("0.10"),
        Decimal("0.15"),
        Decimal("0.20"),
        Decimal("0.25"),
        Decimal("0.30"),
    ]
    assert new.standard_deduction_salaried == 75_000
    assert new.rebate_87a.income_limit == 1_200_000
    assert new.rebate_87a.max_rebate == 60_000
    assert new.rebate_87a.marginal_relief is True

    old = rules.regimes["old"]
    assert old.slab_rates == [Decimal("0.0"), Decimal("0.05"), Decimal("0.20"), Decimal("0.30")]
    assert old.rebate_87a.income_limit == 500_000
    assert old.rebate_87a.marginal_relief is False

    assert rules.cess.health_education == Decimal("0.04")
    assert rules.surcharge.max_rate_new_regime == Decimal("0.25")
    assert [b.above for b in rules.surcharge.thresholds] == [
        5_000_000,
        10_000_000,
        20_000_000,
        50_000_000,
    ]

    assert rules.meta["draft_for_ca_review"] is True


def test_old_regime_deduction_caps_come_from_file() -> None:
    rules = load_rules(RULES_PATH)
    caps = {d.id: d.cap for d in rules.regimes["old"].deductions_allowed}
    assert caps["80c"] == 150_000
    assert caps["80d"] == 25_000


def test_missing_rules_file_raises(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        load_rules(tmp_path / "nope.yaml")


def test_binary_float_rates_are_rejected() -> None:
    bad = {
        "cess": {"health_education": 0.04},
        "surcharge": {"thresholds": [], "max_rate_new_regime": "0.25"},
        "regimes": {
            "new": {
                "slabs": [{"up_to": None, "rate": "0.30"}],
                "standard_deduction_salaried": 75000,
                "rebate_87a": {
                    "income_limit": 1200000,
                    "max_rebate": 60000,
                    "marginal_relief": True,
                },
                "deductions_allowed": [],
            },
            "old": {
                "slabs": [{"up_to": None, "rate": "0.30"}],
                "standard_deduction_salaried": 50000,
                "rebate_87a": {
                    "income_limit": 500000,
                    "max_rebate": 12500,
                    "marginal_relief": False,
                },
                "deductions_allowed": [],
            },
        },
    }
    with pytest.raises(ValidationError, match="binary float rate"):
        TaxRules.model_validate(bad)


def test_malformed_slabs_rejected() -> None:
    bad = {
        "cess": {"health_education": "0.04"},
        "surcharge": {"thresholds": [], "max_rate_new_regime": "0.25"},
        "regimes": {
            "new": {
                "slabs": [
                    {"up_to": 800000, "rate": "0.05"},
                    {"up_to": 400000, "rate": "0.0"},
                    {"up_to": None, "rate": "0.30"},
                ],
                "standard_deduction_salaried": 75000,
                "rebate_87a": {
                    "income_limit": 1200000,
                    "max_rebate": 60000,
                    "marginal_relief": True,
                },
                "deductions_allowed": [],
            },
            "old": {
                "slabs": [{"up_to": None, "rate": "0.30"}],
                "standard_deduction_salaried": 50000,
                "rebate_87a": {
                    "income_limit": 500000,
                    "max_rebate": 12500,
                    "marginal_relief": False,
                },
                "deductions_allowed": [],
            },
        },
    }
    with pytest.raises(ValidationError, match="ascending"):
        TaxRules.model_validate(bad)


def test_rules_require_both_regimes() -> None:
    only_new = {
        "cess": {"health_education": "0.04"},
        "surcharge": {"thresholds": [], "max_rate_new_regime": "0.25"},
        "regimes": {
            "new": {
                "slabs": [{"up_to": None, "rate": "0.30"}],
                "standard_deduction_salaried": 75000,
                "rebate_87a": {
                    "income_limit": 1200000,
                    "max_rebate": 60000,
                    "marginal_relief": True,
                },
                "deductions_allowed": [],
            }
        },
    }
    with pytest.raises(ValidationError, match="new and old"):
        TaxRules.model_validate(only_new)
