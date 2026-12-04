"""Outbox flusher: sends APPROVED emails only, when connectivity returns.

SMTP sits behind a protocol; tests bind FakeSmtp. Idempotency: only
status=="approved" messages are candidates and mark_sent moves them out, so
a message can never be sent twice by this loop (the adapter also sets a
stable Message-ID header for server-side dedup).
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Protocol

from pydantic import BaseModel, ConfigDict

from niti.tools.outbox import OutboxMessage, OutboxStore

Connectivity = Callable[[], Awaitable[bool]]


class SmtpSender(Protocol):
    async def send(self, message: OutboxMessage) -> None: ...


class FakeSmtp:
    """Records sends; never touches a network."""

    def __init__(self) -> None:
        self.sent: list[OutboxMessage] = []

    async def send(self, message: OutboxMessage) -> None:
        self.sent.append(message)


class FlushReport(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    sent: int
    offline: bool = False


async def flush_outbox(
    store: OutboxStore, sender: SmtpSender, connectivity: Connectivity
) -> FlushReport:
    """Offline -> nothing leaves. Online -> approved emails go out once."""
    if not await connectivity():
        return FlushReport(sent=0, offline=True)
    sent = 0
    for message in store.pending_approved():
        await sender.send(message)
        store.mark_sent(message.id if message.id is not None else -1)
        sent += 1
    return FlushReport(sent=sent)
