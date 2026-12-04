"""Calendar tool: local .ics events via icalendar. No cloud, no accounts."""

from __future__ import annotations

import uuid
from datetime import datetime
from pathlib import Path

from icalendar import Calendar, Event
from pydantic import BaseModel, ConfigDict


class CalendarEvent(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    uid: str
    title: str
    when: datetime


def add_event(ics_path: Path, title: str, when: datetime) -> CalendarEvent:
    """Append a VEVENT to the calendar file, creating it if needed."""
    uid = f"niti-{uuid.uuid4().hex[:12]}@local"
    event = Event()
    event.add("uid", uid)
    event.add("summary", title)
    event.add("dtstart", when)

    if ics_path.exists():
        calendar = Calendar.from_ical(ics_path.read_bytes())
    else:
        calendar = Calendar()
        calendar.add("prodid", "-//Niti//local calendar//EN")
        calendar.add("version", "2.0")
    calendar.add_component(event)
    ics_path.parent.mkdir(parents=True, exist_ok=True)
    ics_path.write_bytes(calendar.to_ical())
    return CalendarEvent(uid=uid, title=title, when=when)


def read_events(ics_path: Path) -> list[CalendarEvent]:
    """All events, earliest first."""
    if not ics_path.exists():
        return []
    calendar = Calendar.from_ical(ics_path.read_bytes())
    events = [
        CalendarEvent(
            uid=str(component.get("uid")),
            title=str(component.get("summary")),
            when=_as_datetime(component.decoded("dtstart")),
        )
        for component in calendar.walk("VEVENT")
    ]
    return sorted(events, key=lambda e: e.when)


def _as_datetime(value: object) -> datetime:
    if isinstance(value, datetime):
        return value
    raise ValueError(f"unexpected dtstart type: {type(value)!r}")
