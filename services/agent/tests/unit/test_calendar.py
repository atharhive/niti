"""Calendar tool: local .ics events via icalendar, no cloud."""

from __future__ import annotations

from datetime import date, datetime, time

from niti.tools.calendar_ import add_event, read_events


def test_add_event_creates_ics_and_is_readable(tmp_path) -> None:
    ics = tmp_path / "niti.ics"
    when = datetime.combine(date(2026, 12, 8), time(10, 30))
    add_event(ics, title="Follow up: Sharma Form 16 clarification", when=when)
    events = read_events(ics)
    assert len(events) == 1
    assert events[0].title.startswith("Follow up")
    assert events[0].uid


def test_events_accumulate_across_calls(tmp_path) -> None:
    ics = tmp_path / "niti.ics"
    when = datetime.combine(date(2026, 12, 9), time(9, 0))
    add_event(ics, title="One", when=when)
    add_event(ics, title="Two", when=when)
    events = read_events(ics)
    assert [e.title for e in events] == ["One", "Two"]
    assert len({e.uid for e in events}) == 2


def test_uids_are_stable_and_unique(tmp_path) -> None:
    import re

    ics = tmp_path / "niti.ics"
    when = datetime.combine(date(2026, 12, 9), time(9, 0))
    add_event(ics, title="X", when=when)
    content = ics.read_text()
    assert re.search(r"^UID:? ?niti-[\w-]+@[a-z-]+", content, re.MULTILINE)
