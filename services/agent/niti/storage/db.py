"""SQLite storage (SQLModel): per-client memory, tracker, and uploaded client docs.

Everything persists to one file under data/local/ on the laptop and to a
tmp path in tests. Restart survival is a tested property (F2.7).
"""

from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import JSON, Column
from sqlmodel import Field, Session, SQLModel, create_engine, select


class MemoryNote(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    client_id: str = Field(index=True)
    kind: str  # fact | preference | open_question
    content: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class TrackerEntry(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    client_id: str = Field(index=True, sa_column_kwargs={"unique": True})
    status: str
    pending_items: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class ClientRecord(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    client_id: str = Field(index=True, sa_column_kwargs={"unique": True})
    display_name: str
    pan: str | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class ClientDocument(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    client_id: str = Field(index=True)
    doc_type: str  # form16 | ais | bank
    filename: str
    sha256: str
    stored_path: str
    uploaded_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


def make_engine(path: Path | str) -> Any:
    """Create a SQLite engine with all tables ready."""
    engine = create_engine(f"sqlite:///{path}")
    SQLModel.metadata.create_all(engine)
    return engine


class MemoryStore:
    """Per-client memory: facts, preferences, open questions."""

    def __init__(self, engine: Any) -> None:
        self.engine = engine

    def add_note(self, client_id: str, kind: str, content: str) -> MemoryNote:
        note = MemoryNote(client_id=client_id, kind=kind, content=content)
        with Session(self.engine) as session:
            session.add(note)
            session.commit()
            session.refresh(note)
        return note

    def notes_for(self, client_id: str) -> list[MemoryNote]:
        with Session(self.engine) as session:
            statement = select(MemoryNote).where(MemoryNote.client_id == client_id)
            return list(session.exec(statement))

    def open_questions(self, client_id: str) -> list[MemoryNote]:
        with Session(self.engine) as session:
            statement = select(MemoryNote).where(
                MemoryNote.client_id == client_id, MemoryNote.kind == "open_question"
            )
            return list(session.exec(statement))


class TrackerStore:
    """The firm's client tracker: status + pending items, upsert by client."""

    def __init__(self, engine: Any) -> None:
        self.engine = engine

    def update(self, client_id: str, status: str, pending_items: list[str]) -> TrackerEntry:
        with Session(self.engine) as session:
            statement = select(TrackerEntry).where(TrackerEntry.client_id == client_id)
            entry = session.exec(statement).first()
            if entry is None:
                entry = TrackerEntry(
                    client_id=client_id, status=status, pending_items=pending_items
                )
                session.add(entry)
            else:
                entry.status = status
                entry.pending_items = pending_items
                entry.updated_at = datetime.now(UTC)
            session.commit()
            session.refresh(entry)
            return entry

    def get(self, client_id: str) -> TrackerEntry | None:
        with Session(self.engine) as session:
            statement = select(TrackerEntry).where(TrackerEntry.client_id == client_id)
            return session.exec(statement).first()

    def list_all(self) -> list[TrackerEntry]:
        with Session(self.engine) as session:
            return list(session.exec(select(TrackerEntry)))


class ClientStore:
    """Registry of real firm clients and their uploaded PDF working papers."""

    def __init__(self, engine: Any) -> None:
        self.engine = engine

    def create_client(
        self, client_id: str, display_name: str, pan: str | None = None
    ) -> ClientRecord:
        with Session(self.engine) as session:
            existing = session.exec(
                select(ClientRecord).where(ClientRecord.client_id == client_id)
            ).first()
            if existing is not None:
                raise ValueError(f"client {client_id!r} already exists")
            record = ClientRecord(client_id=client_id, display_name=display_name, pan=pan)
            session.add(record)
            session.commit()
            session.refresh(record)
            return record

    def get_client(self, client_id: str) -> ClientRecord | None:
        with Session(self.engine) as session:
            return session.exec(
                select(ClientRecord).where(ClientRecord.client_id == client_id)
            ).first()

    def list_clients(self) -> list[ClientRecord]:
        with Session(self.engine) as session:
            return list(session.exec(select(ClientRecord)))

    def add_document(
        self,
        client_id: str,
        doc_type: str,
        filename: str,
        sha256: str,
        stored_path: str,
    ) -> ClientDocument:
        with Session(self.engine) as session:
            doc = ClientDocument(
                client_id=client_id,
                doc_type=doc_type,
                filename=filename,
                sha256=sha256,
                stored_path=stored_path,
            )
            session.add(doc)
            session.commit()
            session.refresh(doc)
            return doc

    def list_documents(self, client_id: str) -> list[ClientDocument]:
        with Session(self.engine) as session:
            return list(
                session.exec(select(ClientDocument).where(ClientDocument.client_id == client_id))
            )

    def latest_document(self, client_id: str, doc_type: str) -> ClientDocument | None:
        with Session(self.engine) as session:
            rows = list(
                session.exec(
                    select(ClientDocument).where(
                        ClientDocument.client_id == client_id,
                        ClientDocument.doc_type == doc_type,
                    )
                )
            )
            return rows[-1] if rows else None
