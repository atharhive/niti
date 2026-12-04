"""The eval harness end to end: real samples in, honest report out."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from niti.config import repo_root


def _run(out: Path) -> subprocess.CompletedProcess[str]:
    script = repo_root() / "eval" / "run_eval.py"
    return subprocess.run(
        [sys.executable, str(script), "--out", str(out), "--json"],
        capture_output=True,
        text=True,
        timeout=300,
    )


def test_report_scores_all_20_clients(tmp_path: Path) -> None:
    out = tmp_path / "report.md"
    completed = _run(out)
    assert completed.returncode == 0, completed.stderr

    report = out.read_text()
    assert "20 clients" in report
    assert "5/5 planted mismatches caught" in report
    assert "100% fields correct" in report
    assert "```" in report  # the timing chart


def test_json_sidecar_matches_the_report(tmp_path: Path) -> None:
    import json

    out = tmp_path / "report.md"
    completed = _run(out)
    assert completed.returncode == 0, completed.stderr
    sidecar = tmp_path / "report.json"
    assert sidecar.exists()
    payload = json.loads(sidecar.read_text())
    assert len(payload["clients"]) == 20
    sharma = next(c for c in payload["clients"] if c["client_id"] == "client_01")
    assert sharma["planted_fields"] == ["savings_interest"]
    assert sharma["detected_fields"] == ["savings_interest"]
    assert sharma["parsers_exact"] is True
