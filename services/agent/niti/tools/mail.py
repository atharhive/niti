"""Mail tool: search and read a local Maildir.

The MailBackend protocol mirrors what an IMAP adapter would expose, so the
agent code never changes when the firm's real mailbox is plugged in.
"""

from __future__ import annotations

import mailbox
from pathlib import Path
from typing import Protocol

from pydantic import BaseModel, ConfigDict


class MailSummary(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    message_id: str
    subject: str
    from_addr: str


class Attachment(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    filename: str
    data: bytes


class MailMessage(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    message_id: str
    subject: str
    from_addr: str
    body: str
    attachments: list[Attachment]


class MailBackend(Protocol):
    def search(self, query: str) -> list[MailSummary]: ...
    def read(self, message_id: str) -> MailMessage: ...


class MaildirBackend:
    """Reads a standard Maildir (the synthetic inbox ships as one)."""

    def __init__(self, box_path: Path) -> None:
        self._path = box_path

    def _open(self) -> mailbox.Maildir:
        return mailbox.Maildir(self._path, create=False)

    def search(self, query: str) -> list[MailSummary]:
        needle = query.lower()
        hits: list[MailSummary] = []
        box = self._open()
        try:
            for key in sorted(box.iterkeys()):
                msg = box.get(key)
                if msg is None:
                    continue
                subject = str(msg.get("Subject", ""))
                sender = str(msg.get("From", ""))
                if needle in subject.lower() or needle in sender.lower():
                    hits.append(MailSummary(message_id=key, subject=subject, from_addr=sender))
        finally:
            box.close()
        return hits

    def read(self, message_id: str) -> MailMessage:
        box = self._open()
        try:
            msg = box.get(message_id)
        finally:
            box.close()
        if msg is None:
            raise KeyError(f"no message with id {message_id!r}")
        body = ""
        attachments: list[Attachment] = []
        for part in msg.walk():
            filename = part.get_filename()
            if filename:
                payload = part.get_payload(decode=True)
                attachments.append(
                    Attachment(
                        filename=str(filename),
                        data=payload if isinstance(payload, bytes) else str(payload).encode(),
                    )
                )
            elif part.get_content_type() == "text/plain" and not body:
                raw = part.get_payload(decode=True)
                body = raw.decode(errors="replace") if isinstance(raw, bytes) else str(raw)
        return MailMessage(
            message_id=message_id,
            subject=str(msg.get("Subject", "")),
            from_addr=str(msg.get("From", "")),
            body=body.strip(),
            attachments=attachments,
        )
