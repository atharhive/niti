"""Offline-first outbox (F5): approved emails wait; sends are idempotent.

Tested truths: offline -> no send; online+approved -> send once;
online+not approved -> no send; a message is never sent twice.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from niti.storage.db import make_engine
from niti.tools.outbox import OutboxMessage, OutboxStore
from niti.tools.outbox_sender import FakeSmtp, flush_outbox


class FakeConnectivity:
    def __init__(self, online: bool) -> None:
        self.online = online

    async def __call__(self) -> bool:
        return self.online


@pytest.fixture
def store(tmp_path: Path) -> OutboxStore:
    return OutboxStore(make_engine(tmp_path / "outbox.db"))


class TestQueueing:
    def test_queue_creates_a_draft_with_stable_message_id(self, store: OutboxStore) -> None:
        msg = store.queue(
            to="alpha@example.test",
            subject="Clarification",
            body="Please confirm the interest figure.",
        )
        assert msg.status == "draft"
        assert msg.message_id  # stable, idempotency key

    def test_approve_moves_to_approved(self, store: OutboxStore) -> None:
        msg = store.queue(to="a@x.test", subject="s", body="b")
        store.approve(msg.id)
        assert store.get(msg.id).status == "approved"

    def test_reject_moves_to_rejected(self, store: OutboxStore) -> None:
        msg = store.queue(to="a@x.test", subject="s", body="b")
        store.reject(msg.id)
        assert store.get(msg.id).status == "rejected"

    def test_duplicate_queue_is_rejected_by_message_id(self, store: OutboxStore) -> None:
        store.queue(to="a@x.test", subject="same subject", body="same body", message_id="fixed-id")
        with pytest.raises(ValueError, match="message_id"):
            store.queue(
                to="a@x.test", subject="same subject", body="same body", message_id="fixed-id"
            )


class TestFlush:
    async def test_offline_sends_nothing(self, store: OutboxStore) -> None:
        msg = store.queue(to="a@x.test", subject="s", body="b")
        store.approve(msg.id)
        smtp = FakeSmtp()
        report = await flush_outbox(store, smtp, connectivity=FakeConnectivity(online=False))
        assert report.sent == 0
        assert smtp.sent == []
        assert store.get(msg.id).status == "approved"  # still waiting

    async def test_online_sends_approved_once(self, store: OutboxStore) -> None:
        msg = store.queue(to="a@x.test", subject="s", body="b")
        store.approve(msg.id)
        smtp = FakeSmtp()
        report = await flush_outbox(store, smtp, connectivity=FakeConnectivity(online=True))
        assert report.sent == 1
        assert len(smtp.sent) == 1
        assert store.get(msg.id).status == "sent"

    async def test_online_but_unapproved_sends_nothing(self, store: OutboxStore) -> None:
        store.queue(to="a@x.test", subject="s", body="b")  # left as draft
        smtp = FakeSmtp()
        report = await flush_outbox(store, smtp, connectivity=FakeConnectivity(online=True))
        assert report.sent == 0
        assert smtp.sent == []

    async def test_double_flush_never_resends(self, store: OutboxStore) -> None:
        msg = store.queue(to="a@x.test", subject="s", body="b")
        store.approve(msg.id)
        smtp = FakeSmtp()
        online = FakeConnectivity(online=True)
        await flush_outbox(store, smtp, connectivity=online)
        await flush_outbox(store, smtp, connectivity=online)
        assert len(smtp.sent) == 1  # idempotent by message_id

    async def test_rejected_emails_are_never_sent(self, store: OutboxStore) -> None:
        msg = store.queue(to="a@x.test", subject="s", body="b")
        store.reject(msg.id)
        smtp = FakeSmtp()
        await flush_outbox(store, smtp, connectivity=FakeConnectivity(online=True))
        assert smtp.sent == []


def test_outbox_message_serializes_for_the_ui(store: OutboxStore) -> None:
    msg = store.queue(to="a@x.test", subject="s", body="b")
    restored = OutboxMessage.model_validate(msg.model_dump())
    assert restored.message_id == msg.message_id
