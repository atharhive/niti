"""Model registry: config-driven tiers and the one-click recommendation."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, model_validator

from niti.llm.hardware import HardwareInfo


class TierMatch(BaseModel):
    """One AND-clause. A tier matches when ANY of its clauses holds."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    gpu: Literal["absent", "present"] | None = None
    min_vram_gb: float | None = Field(default=None, ge=0)
    max_ram_gb: float | None = Field(default=None, ge=0)
    min_ram_gb: float | None = Field(default=None, ge=0)
    apple_silicon: bool | None = None


class Tier(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str
    text_model: str
    vision_model: str | None = None
    label: str
    warning: str | None = None
    match_any: list[TierMatch] = Field(min_length=1)


class CatalogDefaults(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    thinking_mode: bool = False
    keep_alive_minutes: int = Field(default=5, ge=0)


class ModelCatalog(BaseModel):
    model_config = ConfigDict(extra="allow")

    ollama_base_url: str = "http://localhost:11434"
    tiers: list[Tier] = Field(min_length=1)
    defaults: CatalogDefaults = Field(default_factory=CatalogDefaults)

    @model_validator(mode="after")
    def _tier_ids_unique(self) -> ModelCatalog:
        ids = [t.id for t in self.tiers]
        if len(set(ids)) != len(ids):
            raise ValueError("tier ids must be unique")
        return self


class ModelChoice(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    tier_id: str
    text_model: str
    vision_model: str | None
    label: str
    warning: str | None = None


def load_catalog(path: Path) -> ModelCatalog:
    with path.open(encoding="utf-8") as fh:
        return ModelCatalog.model_validate(yaml.safe_load(fh))


def _clause_holds(match: TierMatch, hw: HardwareInfo) -> bool:
    if match.gpu == "absent" and hw.gpu_vendor is not None:
        return False
    if match.gpu == "present" and hw.gpu_vendor is None:
        return False
    if match.min_vram_gb is not None and (hw.vram_gb is None or hw.vram_gb < match.min_vram_gb):
        return False
    if match.max_ram_gb is not None and hw.total_ram_gb > match.max_ram_gb:
        return False
    if match.min_ram_gb is not None and hw.total_ram_gb < match.min_ram_gb:
        return False
    if match.apple_silicon and not hw.apple_silicon:
        return False
    return True


def recommend_model(hw: HardwareInfo, catalog: ModelCatalog) -> ModelChoice:
    """Strongest satisfied tier wins; falls back to the weakest tier."""
    for tier in reversed(catalog.tiers):
        if any(_clause_holds(m, hw) for m in tier.match_any):
            return ModelChoice(
                tier_id=tier.id,
                text_model=tier.text_model,
                vision_model=tier.vision_model,
                label=tier.label,
                warning=tier.warning,
            )
    weakest = catalog.tiers[0]
    return ModelChoice(
        tier_id=weakest.id,
        text_model=weakest.text_model,
        vision_model=weakest.vision_model,
        label=weakest.label,
        warning=weakest.warning,
    )
