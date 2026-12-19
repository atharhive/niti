"""Hardware detection: graceful degradation, injectable command runners.

The VPS has no GPU and no nvidia-smi — detection must still return a usable
HardwareInfo with failure notes, never crash.
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

import pytest

from niti.llm.hardware import ExecResult, detect_hardware


def _runner(outputs: dict[str, ExecResult | Exception]) -> Callable[[str], ExecResult]:
    """Fake command runner: maps 'first token of cmd' to canned output/exception."""

    def run(cmd: str) -> ExecResult:
        key = cmd.split()[0]
        if key in outputs:
            out = outputs[key]
            if isinstance(out, Exception):
                raise out
            return out
        raise FileNotFoundError(cmd)

    return run


def _meminfo_reader(content: str) -> Callable[[Path], str]:
    return lambda _path: content


class TestLinuxDetection:
    def test_nvidia_gpu_detected(self) -> None:
        hw = detect_hardware(
            exec_cmd=_runner({"nvidia-smi": ExecResult(stdout="NVIDIA RTX 2050, 4096 MiB")}),
            read_text=_meminfo_reader("MemTotal:       16384000 kB\n"),
            platform="linux",
        )
        assert hw.gpu_vendor == "nvidia"
        assert hw.gpu_model == "NVIDIA RTX 2050"
        assert hw.vram_gb == 4.0
        assert hw.total_ram_gb == pytest.approx(15.6, abs=0.3)
        assert hw.detection_failures == []

    def test_no_gpu_degrades_gracefully(self) -> None:
        hw = detect_hardware(
            exec_cmd=_runner({"nvidia-smi": FileNotFoundError("no nvidia-smi")}),
            read_text=_meminfo_reader("MemTotal:       16384000 kB\n"),
            platform="linux",
        )
        assert hw.gpu_vendor is None
        assert hw.vram_gb is None
        assert hw.detection_failures  # the miss is recorded, not silent

    def test_vram_rounds_to_nearest_gb(self) -> None:
        hw = detect_hardware(
            exec_cmd=_runner({"nvidia-smi": ExecResult(stdout="NVIDIA RTX 4060, 8188 MiB")}),
            read_text=_meminfo_reader("MemTotal:       32768000 kB\n"),
            platform="linux",
        )
        assert hw.vram_gb == 8.0


class TestMacDetection:
    def test_apple_silicon_unified_memory(self) -> None:
        hw = detect_hardware(
            exec_cmd=_runner(
                {
                    "sysctl": ExecResult(
                        stdout="hw.memsize: 17179869184\nmachdep.cpu.brand_string: Apple M2\n"
                    ),
                    "system_profiler": ExecResult(stdout="Chipset Model: Apple M2\n"),
                }
            ),
            read_text=lambda _p: (_ for _ in ()).throw(FileNotFoundError("no /proc on mac")),
            platform="darwin",
        )
        assert hw.apple_silicon is True
        assert hw.total_ram_gb == 16.0
        assert hw.detection_failures == []


class TestUnknownEnvironment:
    def test_everything_missing_still_returns(self) -> None:
        hw = detect_hardware(
            exec_cmd=_runner({}),
            read_text=lambda _p: (_ for _ in ()).throw(FileNotFoundError("no /proc")),
            platform="linux",
        )
        assert hw.total_ram_gb == 0.0
        assert len(hw.detection_failures) >= 2


def test_real_detection_on_this_vps() -> None:
    """Smoke: the real path must run on any host (CPU or GPU) and never raise."""
    hw = detect_hardware()
    assert hw.os in {"linux", "macos", "windows"}
    assert hw.gpu_vendor in {None, "nvidia", "amd", "apple", "intel"}
