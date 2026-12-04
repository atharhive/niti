"""Typed loading of versioned tax rule files (ADR-0003).

`tax.compute` is a pure function over these models; the YAML is the only place
fiscal parameters live.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, ConfigDict, Field, model_validator


class Slab(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    up_to: int | None = None  # None = no upper bound (final slab)
    rate: float = Field(ge=0, le=1)


class RebateRule(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    income_limit: int = Field(ge=0)
    max_rebate: int = Field(ge=0)
    marginal_relief: bool = False


class DeductionCap(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str
    cap: int | None = None


class RegimeRule(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    slabs: list[Slab] = Field(min_length=1)
    standard_deduction_salaried: int = Field(ge=0)
    rebate_87a: RebateRule
    deductions_allowed: list[DeductionCap] = Field(default_factory=list)
    deductions_disallowed: list[str] = Field(default_factory=list)

    @property
    def slab_rates(self) -> list[float]:
        return [s.rate for s in self.slabs]

    @model_validator(mode="after")
    def _slabs_ordered(self) -> RegimeRule:
        ups = [s.up_to for s in self.slabs[:-1]]
        clean: list[int] = [u for u in ups if u is not None]
        if len(clean) != len(ups) or clean != sorted(clean) or len(set(clean)) != len(clean):
            raise ValueError("slabs must be strictly ascending with up_to set on all but the last")
        if self.slabs[-1].up_to is not None:
            raise ValueError("the final slab must have up_to: null (no upper bound)")
        return self


class SurchargeBand(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    above: int = Field(ge=0)
    rate: float = Field(ge=0, le=1)


class SurchargeRule(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    thresholds: list[SurchargeBand] = Field(default_factory=list)
    max_rate_new_regime: float = Field(ge=0, le=1)


class CessRule(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    health_education: float = Field(ge=0, le=1)


class TaxRules(BaseModel):
    model_config = ConfigDict(extra="allow")

    cess: CessRule
    surcharge: SurchargeRule
    regimes: dict[str, RegimeRule]
    meta: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _both_regimes(self) -> TaxRules:
        missing = {"new", "old"} - set(self.regimes)
        if missing:
            raise ValueError(
                f"rules file must define new and old regimes; missing {sorted(missing)}"
            )
        return self


def load_rules(path: Path) -> TaxRules:
    """Parse and validate a rule file. Raises FileNotFoundError on a bad path."""
    with path.open(encoding="utf-8") as fh:
        data = yaml.safe_load(fh)
    return TaxRules.model_validate(data)
