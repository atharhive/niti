"""The offline-first outbox (F5): approved emails wait in SQLite.

Statuses: draft -> approved -> sent, or draft -> rejected.
message_id is unique and stable: the idempotency key that guarantees a
message is never sent twice.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlmodel import Field, Session, SQLModel, select


class OutboxMessage(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    message_id: str = Field(index=True, sa_column_kwargs={"unique": True})
    to_addr: str
    subject: str
    body: str
    status: str = "draft"  # draft | approved | sent | rejected
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    sent_at: datetime | None = None


class OutboxStore:
    def __init__(self, engine: Any) -> None:
        self.engine = engine

    def queue(
        self,
        to: str,
        subject: str,
        body: str,
        message_id: str | None = None,
    ) -> OutboxMessage:
        """Queue a draft. Duplicate message_ids are refused (idempotency)."""
        message_id = message_id or f"niti-{uuid.uuid4().hex}"
        with Session(self.engine) as session:
            existing = session.exec(
                select(OutboxMessage).where(OutboxMessage.message_id == message_id)
            ).first()
            if existing is not None:
                raise ValueError(f"message_id {message_id!r} is already queued")
            msg = OutboxMessage(message_id=message_id, to_addr=to, subject=subject, body=body)
            session.add(msg)
            session.commit()
            session.refresh(msg)
            return msg

    def approve(self, message_pk: int) -> OutboxMessage | None:
        return self._set_status(message_pk, "approved")

    def reject(self, message_pk: int) -> OutboxMessage | None:
        return self._set_status(message_pk, "rejected")

    def mark_sent(self, message_pk: int) -> OutboxMessage | None:
        with Session(self.engine) as session:
            msg = session.get(OutboxMessage, message_pk)
            if msg is None:
                return None
            msg.status = "sent"
            msg.sent_at = datetime.now(UTC)
            session.add(msg)
            session.commit()
            session.refresh(msg)
            return msg

    def get(self, message_pk: int) -> OutboxMessage | None:
        with Session(self.engine) as session:
            return session.get(OutboxMessage, message_pk)

    def pending_approved(self) -> list[OutboxMessage]:
        with Session(self.engine) as session:
            statement = select(OutboxMessage).where(OutboxMessage.status == "approved")
            return list(session.exec(statement))

    def counts(self) -> dict[str, int]:
        """Status counts for the UI badge."""
        with Session(self.engine) as session:
            messages = list(session.exec(select(OutboxMessage)))
        counts: dict[str, int] = {"draft": 0, "approved": 0, "sent": 0, "rejected": 0}
        for msg in messages:
            counts[msg.status] = counts.get(msg.status, 0) + 1
        return counts

    def _set_status(self, message_pk: int, status: str) -> OutboxMessage | None:
        with Session(self.engine) as session:
            msg = session.get(OutboxMessage, message_pk)
            if msg is None:
                return None
            msg.status = status
            session.add(msg)
            session.commit()
            session.refresh(msg)
            return msg
