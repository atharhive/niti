"""End-to-end generator slice: CLI produces a complete, valid, deterministic dataset."""

from __future__ import annotations

import hashlib
import subprocess
import sys
from pathlib import Path

from niti.config import repo_root
from niti.domain import GroundTruth


def _run(out: Path, seed: int) -> None:
    script = repo_root() / "scripts" / "generate_synthetic_clients.py"
    result = subprocess.run(
        [sys.executable, str(script), "--seed", str(seed), "--count", "3", "--out", str(out)],
        capture_output=True,
        text=True,
        timeout=120,
    )
    assert result.returncode == 0, result.stderr


def test_cli_produces_valid_dataset(tmp_path: Path) -> None:
    out = tmp_path / "samples"
    _run(out, seed=42)

    manifest = (out / "manifest.json").read_text()
    assert '"seed": 42' in manifest
    assert '"client_id": "client_01"' in manifest

    client_dir = out / "client_01"
    assert (client_dir / "truth.json").is_file()
    assert (client_dir / "mail" / "new").is_dir()
    pdfs = sorted(p.name for p in client_dir.glob("*.pdf"))
    assert pdfs == [
        "AIS_TEST_Alpha_Sharma.pdf",
        "Bank_TEST_Alpha_Sharma.pdf",
        "Form16_TEST_Alpha_Sharma.pdf",
    ]

    truth = GroundTruth.model_validate_json((client_dir / "truth.json").read_text())
    assert truth.client.name == "TEST Alpha Sharma"
    assert truth.ais.savings_interest == 14_200


def test_cli_output_is_byte_identical_for_same_seed(tmp_path: Path) -> None:
    a, b = tmp_path / "a", tmp_path / "b"
    _run(a, seed=9)
    _run(b, seed=9)

    files_a = sorted(p for p in a.rglob("*") if p.is_file())
    files_b = sorted(p for p in b.rglob("*") if p.is_file())
    assert [p.relative_to(a) for p in files_a] == [p.relative_to(b) for p in files_b]
    for fa, fb in zip(files_a, files_b, strict=True):
        assert (
            hashlib.sha256(fa.read_bytes()).hexdigest()
            == hashlib.sha256(fb.read_bytes()).hexdigest()
        ), fa
