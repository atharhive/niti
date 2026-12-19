#!/usr/bin/env python3
"""Generate Niti's synthetic sample clients.

Creates <out>/client_XX/ with Form 16, bank statement and AIS PDFs, a Maildir
inbox, and a ground-truth JSON the eval harness scores against. Everything is
obviously fake (TEST names/PANs) and byte-deterministic for a given seed.

Usage:
    python scripts/generate_synthetic_clients.py [--seed 2026] [--count 20] \
        [--out data/samples]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services" / "agent"))

from niti.domain import GroundTruth  # noqa: E402
from niti.synth.maildir import write_client_maildir  # noqa: E402
from niti.synth.render import render_ais_pdf, render_bank_pdf, render_form16_pdf  # noqa: E402
from niti.synth.spec import build_batch  # noqa: E402


def generate_client(gt: GroundTruth, out_dir: Path) -> dict[str, object]:
    """Write one client's folder; returns the manifest entry."""
    client_dir = out_dir / gt.client.client_id
    client_dir.mkdir(parents=True, exist_ok=True)

    form16_path = client_dir / f"Form16_{gt.client.name.replace(' ', '_')}.pdf"
    bank_path = client_dir / f"Bank_{gt.client.name.replace(' ', '_')}.pdf"
    ais_path = client_dir / f"AIS_{gt.client.name.replace(' ', '_')}.pdf"
    render_form16_pdf(gt, form16_path)
    render_bank_pdf(gt, bank_path)
    render_ais_pdf(gt, ais_path)

    write_client_maildir(
        gt,
        client_dir / "mail",
        pdfs={p.name: p.read_bytes() for p in (form16_path, bank_path, ais_path)},
    )

    truth_path = client_dir / "truth.json"
    truth_path.write_text(gt.model_dump_json(indent=2), encoding="utf-8")

    return {
        "client_id": gt.client.client_id,
        "name": gt.client.name,
        "pan": gt.client.pan,
        "planted_mismatches": [pm.field for pm in gt.planted_mismatches],
        "truth": truth_path.relative_to(out_dir).as_posix(),
        "files": [p.name for p in (form16_path, bank_path, ais_path)],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--count", type=int, default=20)
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "data" / "samples")
    args = parser.parse_args(argv)

    out_dir: Path = args.out
    out_dir.mkdir(parents=True, exist_ok=True)
    batch = build_batch(seed=args.seed, count=args.count)

    entries = [generate_client(gt, out_dir) for gt in batch]
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(
        __import__("json").dumps({"seed": args.seed, "clients": entries}, indent=2) + "\n",
        encoding="utf-8",
    )

    planted = sum(1 for e in entries if e["planted_mismatches"])
    print(f"generated {len(entries)} clients in {out_dir} ({planted} with planted mismatches)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
