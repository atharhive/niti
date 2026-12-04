"""Typed configuration loading for Niti.

Paths are resolved from the repo root (this file lives at
``services/agent/niti/config.py``), and every loader takes an explicit path so
tests can point them at fixtures. Secrets never live here (see ADR on .env).
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml


def repo_root() -> Path:
    """Absolute path of the repository root."""
    return Path(__file__).resolve().parents[3]


def config_dir() -> Path:
    return repo_root() / "config"


def samples_dir() -> Path:
    return repo_root() / "data" / "samples"


def load_yaml(path: Path) -> Any:
    """Parse a YAML file. Callers validate the shape into Pydantic models."""
    with path.open(encoding="utf-8") as fh:
        return yaml.safe_load(fh)


@lru_cache(maxsize=8)
def cached_yaml(path: str) -> Any:
    """Cached loader for hot paths (policy, model tiers).

    Tests use uncached :func:`load_yaml` with explicit paths; production code
    that re-reads the same file per request uses this.
    """
    return load_yaml(Path(path))
