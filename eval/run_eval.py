#!/usr/bin/env python3
"""Run Niti's pipeline over every synthetic client and write eval/report.md (F9).

The deterministic slice (parse -> reconcile) runs anywhere, including CI.
On the laptop, `--agent` additionally drives the full local-model agent and
records true end-to-end timing (see docs/DEMO.md).

Usage:
    python eval/run_eval.py [--samples data/samples] [--out eval/report.md]
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services" / "agent"))

from niti.domain import GroundTruth  # noqa: E402
from niti.eval.scoring import EvalClientResult, render_report  # noqa: E402
from niti.tools.parsers.ais import parse_ais_pdf  # noqa: E402
from niti.tools.parsers.bank import parse_bank_pdf  # noqa: E402
from niti.tools.parsers.form16 import parse_form16_pdf  # noqa: E402
from niti.tools.tax.reconcile import reconcile  # noqa: E402


def evaluate_client(client_dir: Path) -> EvalClientResult:
    truth = GroundTruth.model_validate_json((client_dir / "truth.json").read_text())
    start = time.monotonic()

    form16 = parse_form16_pdf(next(client_dir.glob("Form16_*.pdf")))
    ais = parse_ais_pdf(next(client_dir.glob("AIS_*.pdf")))
    bank = parse_bank_pdf(next(client_dir.glob("Bank_*.pdf")))
    mismatches = reconcile(form16, ais, bank)
    seconds = time.monotonic() - start

    parsers_exact = (form16, ais, bank) == (truth.form16, truth.ais, truth.bank)
    return EvalClientResult(
        client_id=truth.client.client_id,
        planted_fields=[pm.field for pm in truth.planted_mismatches],
        detected_fields=[m.field for m in mismatches],
        parsers_exact=parsers_exact,
        seconds=seconds,
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--samples", type=Path, default=Path(__file__).resolve().parents[1] / "data" / "samples"
    )
    parser.add_argument(
        "--out", type=Path, default=Path(__file__).resolve().parent / "report.md"
    )
    parser.add_argument("--manual-minutes", type=float, default=45.0)
    parser.add_argument("--json", action="store_true", help="also write machine-readable results")
    args = parser.parse_args(argv)

    client_dirs = sorted(p for p in args.samples.iterdir() if p.is_dir() and (p / "truth.json").exists())
    if not client_dirs:
        print(f"no synthetic clients under {args.samples}")
        return 1

    results = [evaluate_client(d) for d in client_dirs]
    report = render_report(results, manual_estimate_minutes=args.manual_minutes)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(report, encoding="utf-8")

    if args.json:
        payload = {
            "clients": [json.loads(r.model_dump_json()) for r in results],
        }
        args.out.with_suffix(".json").write_text(json.dumps(payload, indent=2), encoding="utf-8")

    print(report)
    print(f"written: {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
