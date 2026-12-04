"""recommend_model: every tier and edge case, driven by config/models.yaml."""

from __future__ import annotations

from niti.config import config_dir
from niti.llm.hardware import HardwareInfo
from niti.llm.models import ModelCatalog, ModelChoice, load_catalog, recommend_model

CATALOG: ModelCatalog = load_catalog(config_dir() / "models.yaml")


def hw(**kwargs) -> HardwareInfo:
    defaults: dict[str, object] = {
        "os": "linux",
        "cpu": "TestCPU",
        "total_ram_gb": 16.0,
        "gpu_vendor": "nvidia",
        "gpu_model": "RTX 2050",
        "vram_gb": 4.0,
        "apple_silicon": False,
        "detection_failures": [],
    }
    defaults.update(kwargs)
    return HardwareInfo.model_validate(defaults)


class TestTierSelection:
    def test_demo_laptop_rtx_2050_gets_standard(self) -> None:
        """The brief's demo machine: RTX 2050, 4 GB VRAM, 16 GB RAM."""
        choice = recommend_model(hw(vram_gb=4.0, total_ram_gb=16.0), CATALOG)
        assert choice.tier_id == "standard"
        assert choice.text_model == "qwen3:4b"
        assert choice.vision_model == "qwen2.5vl:3b"
        assert choice.warning is None

    def test_8gb_vram_gets_best(self) -> None:
        choice = recommend_model(hw(vram_gb=8.0), CATALOG)
        assert choice.tier_id == "best"
        assert choice.text_model == "qwen3:8b"

    def test_weak_cpu_machine_gets_lite_with_warning(self) -> None:
        choice = recommend_model(
            hw(gpu_vendor=None, gpu_model=None, vram_gb=None, total_ram_gb=8.0), CATALOG
        )
        assert choice.tier_id == "lite"
        assert choice.text_model == "qwen3:1.7b"
        assert choice.vision_model is None
        assert choice.warning is not None

    def test_cpu_only_16gb_gets_standard(self) -> None:
        choice = recommend_model(
            hw(gpu_vendor=None, gpu_model=None, vram_gb=None, total_ram_gb=16.0), CATALOG
        )
        assert choice.tier_id == "standard"

    def test_apple_silicon_16gb_gets_best(self) -> None:
        choice = recommend_model(
            hw(
                apple_silicon=True, gpu_vendor=None, gpu_model=None, vram_gb=None, total_ram_gb=16.0
            ),
            CATALOG,
        )
        assert choice.tier_id == "best"

    def test_detection_failure_falls_back_safely(self) -> None:
        """No GPU info at all, plenty of RAM: standard, but noted as uncertain."""
        choice = recommend_model(
            hw(
                gpu_vendor=None,
                gpu_model=None,
                vram_gb=None,
                total_ram_gb=32.0,
                detection_failures=["nvidia-smi not found"],
            ),
            CATALOG,
        )
        assert choice.tier_id == "standard"

    def test_nothing_matches_defaults_to_lite(self) -> None:
        choice = recommend_model(
            hw(gpu_vendor=None, gpu_model=None, vram_gb=None, total_ram_gb=4.0), CATALOG
        )
        assert choice.tier_id == "lite"


class TestCatalog:
    def test_catalog_defaults(self) -> None:
        assert CATALOG.defaults.thinking_mode is False
        assert CATALOG.defaults.keep_alive_minutes == 5

    def test_tiers_ordered_weakest_to_strongest(self) -> None:
        assert [t.id for t in CATALOG.tiers] == ["lite", "standard", "best"]

    def test_choice_is_a_typed_model(self) -> None:
        choice = ModelChoice(
            tier_id="standard",
            text_model="qwen3:4b",
            vision_model="qwen2.5vl:3b",
            label="Standard",
            warning=None,
        )
        assert ModelChoice.model_validate(choice.model_dump()) == choice
