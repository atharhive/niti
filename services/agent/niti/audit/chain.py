"""Tamper-evident audit log (F4): an append-only hash chain on disk.

Each entry hashes the previous entry. verify_chain() re-derives the whole
chain and compares against the head sidecar, so editing values, reordering,
or truncating the file all fail verification.
"""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path

from pydantic import BaseModel, ConfigDict

GENESIS = "0" * 64


class AuditEntry(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    seq: int
    ts: str  # ISO-8601 UTC
    action: str
    detail: str
    prev_hash: str
    hash: str


def _entry_hash(seq: int, ts: str, action: str, detail: str, prev_hash: str) -> str:
    material = f"{seq}|{ts}|{action}|{detail}|{prev_hash}".encode()
    return hashlib.sha256(material).hexdigest()


class AuditLog:
    def __init__(self, path: Path) -> None:
        self.path = path
        self.head_path = path.with_suffix(path.suffix + ".head")
        path.parent.mkdir(parents=True, exist_ok=True)

    def entries(self) -> list[AuditEntry]:
        if not self.path.exists():
            return []
        rows = [json.loads(line) for line in self.path.read_text().splitlines() if line.strip()]
        return [AuditEntry.model_validate(row) for row in rows]

    def append(self, action: str, detail: str) -> AuditEntry:
        existing = self.entries()
        seq = existing[-1].seq + 1 if existing else 1
        prev_hash = existing[-1].hash if existing else GENESIS
        ts = datetime.now(UTC).isoformat()
        entry = AuditEntry(
            seq=seq,
            ts=ts,
            action=action,
            detail=detail,
            prev_hash=prev_hash,
            hash=_entry_hash(seq, ts, action, detail, prev_hash),
        )
        with self.path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry.model_dump()) + "\n")
        self._write_head(entry)
        return entry

    def verify_chain(self) -> bool:
        """Recompute the chain and check it against the head sidecar."""
        entries = self.entries()
        if not entries:
            return not self.head_path.exists()

        prev = GENESIS
        for expected_seq, entry in enumerate(entries, start=1):
            if entry.seq != expected_seq or entry.prev_hash != prev:
                return False
            recomputed = _entry_hash(
                entry.seq, entry.ts, entry.action, entry.detail, entry.prev_hash
            )
            if entry.hash != recomputed:
                return False
            prev = entry.hash

        if not self.head_path.exists():
            return False
        head = json.loads(self.head_path.read_text())
        return bool(head == {"seq": entries[-1].seq, "hash": entries[-1].hash})

    def _write_head(self, entry: AuditEntry) -> None:
        self.head_path.write_text(json.dumps({"seq": entry.seq, "hash": entry.hash}))
