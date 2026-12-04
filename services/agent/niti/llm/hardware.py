"""Hardware detection with graceful degradation.

Every probe is injectable (command runner, file reader) so tests run with
canned outputs. On the CI/VPS there is no GPU and no nvidia-smi — detection
must still return a usable HardwareInfo with the misses recorded, never crash.
"""

from __future__ import annotations

import platform as platform_module
import re
import subprocess
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field


@dataclass(frozen=True)
class ExecResult:
    stdout: str


ExecCmd = Callable[[str], ExecResult]  # raises if the binary is missing
ReadText = Callable[[Path], str]


class HardwareInfo(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    os: str  # linux | macos | windows
    cpu: str
    total_ram_gb: float = Field(ge=0)
    gpu_vendor: str | None = None
    gpu_model: str | None = None
    vram_gb: float | None = Field(default=None, ge=0)
    apple_silicon: bool = False
    detection_failures: list[str] = Field(default_factory=list)


def _real_exec(cmd: str) -> ExecResult:
    result = subprocess.run(cmd.split(), capture_output=True, text=True, timeout=10)
    if result.returncode != 0:
        raise RuntimeError(f"{cmd.split()[0]} exited {result.returncode}")
    return ExecResult(stdout=result.stdout)


def _real_read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _os_name(pf: str) -> str:
    return {"darwin": "macos"}.get(pf, pf)


def _cpu_name(exec_cmd: ExecCmd, pf: str) -> str:
    if pf == "darwin":
        try:
            out = exec_cmd("sysctl -n machdep.cpu.brand_string")
            return out.stdout.strip() or "unknown"
        except Exception:  # noqa: BLE001 - informational only
            return "unknown"
    return platform_module.processor() or "unknown"


def _linux_ram_gb(read_text: ReadText) -> float:
    for line in read_text(Path("/proc/meminfo")).splitlines():
        if line.startswith("MemTotal:"):
            kb = int(line.split()[1])
            return round(kb / 1_048_576, 1)
    raise ValueError("MemTotal not found in /proc/meminfo")


def _mac_ram_gb(exec_cmd: ExecCmd) -> float:
    out = exec_cmd("sysctl hw.memsize")
    match = re.search(r"hw\.memsize:\s*(\d+)", out.stdout)
    if not match:
        raise ValueError("hw.memsize not reported")
    return round(int(match.group(1)) / 2**30, 1)


def _nvidia(exec_cmd: ExecCmd) -> tuple[str, str, float]:
    out = exec_cmd("nvidia-smi --query-gpu=name,memory.total --format=csv,noheader")
    first = out.stdout.strip().splitlines()[0]
    name, mem = (part.strip() for part in first.split(","))
    mib = re.search(r"(\d+)", mem)
    if mib is None:
        raise ValueError(f"no MiB figure in nvidia-smi output: {mem!r}")
    return "nvidia", name, float(round(int(mib.group(1)) / 1024))


def detect_hardware(
    exec_cmd: ExecCmd = _real_exec,
    read_text: ReadText = _real_read,
    platform: str | None = None,
) -> HardwareInfo:
    """Scan the machine. Unknown probes degrade to None + a failure note."""
    pf = (platform or platform_module.system()).lower()
    failures: list[str] = []

    cpu = _cpu_name(exec_cmd, pf)

    ram = 0.0
    apple = False
    if pf == "darwin":
        try:
            ram = _mac_ram_gb(exec_cmd)
            apple = "Apple" in cpu
        except Exception as err:  # noqa: BLE001 - degrade, don't crash
            failures.append(f"mac RAM probe failed: {err}")
    elif pf == "linux":
        try:
            ram = _linux_ram_gb(read_text)
        except Exception as err:  # noqa: BLE001
            failures.append(f"linux RAM probe failed: {err}")
    else:
        failures.append(f"RAM detection not implemented for {pf}")

    vendor: str | None = None
    model: str | None = None
    vram: float | None = None
    if pf != "darwin":
        try:
            vendor, model, vram = _nvidia(exec_cmd)
        except Exception as err:  # noqa: BLE001
            failures.append(f"nvidia-smi unavailable ({err}); assuming no discrete GPU")

    return HardwareInfo(
        os=_os_name(pf),
        cpu=cpu,
        total_ram_gb=ram,
        gpu_vendor=vendor,
        gpu_model=model,
        vram_gb=vram,
        apple_silicon=apple,
        detection_failures=failures,
    )
