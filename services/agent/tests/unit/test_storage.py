"""Per-client memory and tracker in SQLite: must survive restarts (F2.7)."""

from __future__ import annotations

from pathlib import Path

from niti.storage.db import MemoryStore, TrackerStore, make_engine


def test_notes_are_scoped_to_a_client(tmp_path: Path) -> None:
    engine = make_engine(tmp_path / "niti.db")
    mem = MemoryStore(engine)
    mem.add_note("client_01", "fact", "Prefers the new regime since FY2024-25.")
    mem.add_note("client_01", "open_question", "Was the FD broken prematurely in Aug?")
    mem.add_note("client_02", "fact", "Runs a proprietorship.")

    notes = mem.notes_for("client_01")
    assert len(notes) == 2
    assert all(n.client_id == "client_01" for n in notes)
    assert notes[0].content.startswith("Prefers the new regime")


def test_memory_survives_a_restart(tmp_path: Path) -> None:
    db = tmp_path / "niti.db"
    MemoryStore(make_engine(db)).add_note("client_01", "fact", "PAN on file is TESTP0001X.")

    reopened = MemoryStore(make_engine(db))
    assert reopened.notes_for("client_01")[0].content == "PAN on file is TESTP0001X."


def test_open_questions_are_queryable(tmp_path: Path) -> None:
    engine = make_engine(tmp_path / "niti.db")
    mem = MemoryStore(engine)
    mem.add_note("client_01", "open_question", "Missing Form 16 Part B?")
    assert [n.content for n in mem.open_questions("client_01")] == ["Missing Form 16 Part B?"]


def test_tracker_upsert_and_list(tmp_path: Path) -> None:
    engine = make_engine(tmp_path / "niti.db")
    tracker = TrackerStore(engine)
    tracker.update(
        "client_01", status="itr_drafted", pending_items=["email approval", "tally entry"]
    )
    tracker.update("client_02", status="awaiting_documents", pending_items=["bank statement"])

    entry = tracker.get("client_01")
    assert entry is not None
    assert entry.status == "itr_drafted"
    assert entry.pending_items == ["email approval", "tally entry"]

    all_ids = {e.client_id for e in tracker.list_all()}
    assert all_ids == {"client_01", "client_02"}


def test_tracker_update_overwrites_previous_state(tmp_path: Path) -> None:
    engine = make_engine(tmp_path / "niti.db")
    tracker = TrackerStore(engine)
    tracker.update("client_01", status="itr_drafted", pending_items=["a"])
    tracker.update("client_01", status="itr_reviewed", pending_items=[])
    entry = tracker.get("client_01")
    assert entry is not None and entry.status == "itr_reviewed" and entry.pending_items == []


def test_missing_client_returns_none(tmp_path: Path) -> None:
    tracker = TrackerStore(make_engine(tmp_path / "niti.db"))
    assert tracker.get("client_99") is None
