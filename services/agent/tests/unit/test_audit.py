"""Audit log: append-only, hash-chained, tamper-evident (F4.4, F4.5).

Tampering with ANY entry — values or ordering — must break verify_chain().
"""

from __future__ import annotations

import json
from pathlib import Path

from niti.audit.chain import AuditLog


def test_append_and_verify_round_trip(tmp_path: Path) -> None:
    log = AuditLog(tmp_path / "audit.jsonl")
    log.append("pdf.extract", "read Form16_TEST_Alpha_Sharma.pdf")
    log.append("tax.reconcile", "1 mismatch: savings_interest")
    log.append("outbox.queue_email", "draft queued, awaiting approval")

    entries = log.entries()
    assert [e.seq for e in entries] == [1, 2, 3]
    assert entries[0].prev_hash == "0" * 64
    assert log.verify_chain() is True


def test_chain_links_each_entry_to_the_previous(tmp_path: Path) -> None:
    log = AuditLog(tmp_path / "audit.jsonl")
    log.append("a", "1")
    log.append("b", "2")
    entries = log.entries()
    assert entries[1].prev_hash == entries[0].hash


def test_tampering_with_a_value_breaks_the_chain(tmp_path: Path) -> None:
    path = tmp_path / "audit.jsonl"
    log = AuditLog(path)
    log.append("pdf.extract", "original detail")
    log.append("tax.compute", "97,500")

    rows = [json.loads(line) for line in path.read_text().splitlines()]
    rows[0]["detail"] = "altered detail"
    path.write_text("\n".join(json.dumps(r) for r in rows) + "\n")

    assert AuditLog(path).verify_chain() is False


def test_tampering_with_order_breaks_the_chain(tmp_path: Path) -> None:
    path = tmp_path / "audit.jsonl"
    log = AuditLog(path)
    log.append("a", "1")
    log.append("b", "2")
    log.append("c", "3")

    rows = [json.loads(line) for line in path.read_text().splitlines()]
    path.write_text("\n".join(json.dumps(r) for r in reversed(rows)) + "\n")

    assert AuditLog(path).verify_chain() is False


def test_truncating_the_log_breaks_the_chain(tmp_path: Path) -> None:
    path = tmp_path / "audit.jsonl"
    log = AuditLog(path)
    log.append("a", "1")
    log.append("b", "2")

    lines = path.read_text().splitlines()
    path.write_text(lines[0] + "\n")

    assert AuditLog(path).verify_chain() is False


def test_reopening_the_log_continues_the_chain(tmp_path: Path) -> None:
    path = tmp_path / "audit.jsonl"
    AuditLog(path).append("a", "1")
    reopened = AuditLog(path)
    reopened.append("b", "2")
    assert reopened.verify_chain() is True
    assert reopened.entries()[-1].seq == 2
