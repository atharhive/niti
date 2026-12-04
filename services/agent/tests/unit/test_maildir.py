"""Maildir writer: sample inboxes must be readable by the standard mailbox module.

The writer takes attachment bytes, not files — the CLI script is responsible
for rendering PDFs first. This keeps the unit free of reportlab.
"""

from __future__ import annotations

import mailbox

import pytest

from niti.domain import GroundTruth
from niti.synth.maildir import write_client_maildir
from niti.synth.spec import build_client

FAKE_PDFS = {
    "Form16_TEST_Alpha_Sharma.pdf": b"%PDF-fake-form16",
    "Bank_TEST_Alpha_Sharma.pdf": b"%PDF-fake-bank",
    "AIS_TEST_Alpha_Sharma.pdf": b"%PDF-fake-ais",
}


@pytest.fixture
def synth_client() -> GroundTruth:
    return build_client(index=1, seed=2026)


def test_writes_three_messages_with_attachments(synth_client, tmp_path):
    box_path = tmp_path / "mail"
    write_client_maildir(synth_client, box_path, pdfs=FAKE_PDFS)
    box = mailbox.Maildir(box_path, create=False)
    msgs = list(box)
    assert len(msgs) == 3
    subjects = {m["Subject"] for m in msgs}
    assert "Form 16 - FY 2025-26" in subjects

    form16_msg = next(m for m in msgs if m["Subject"].startswith("Form 16"))
    attachments = [part.get_filename() for part in form16_msg.walk() if part.get_filename()]
    assert attachments == ["Form16_TEST_Alpha_Sharma.pdf"]


def test_maildir_structure_exists(synth_client, tmp_path):
    box_path = tmp_path / "mail"
    write_client_maildir(synth_client, box_path, pdfs=FAKE_PDFS)
    assert (box_path / "cur").is_dir()
    assert (box_path / "new").is_dir()
    assert (box_path / "tmp").is_dir()


def test_bodies_survive_round_trip(synth_client, tmp_path):
    box_path = tmp_path / "mail"
    write_client_maildir(synth_client, box_path, pdfs=FAKE_PDFS)
    box = mailbox.Maildir(box_path, create=False)
    bodies: list[str] = []
    for m in box:
        for part in m.walk():
            if part.get_content_type() == "text/plain" and not part.get_filename():
                payload = part.get_payload(decode=True)
                bodies.append(payload.decode() if isinstance(payload, bytes) else str(payload))
    assert any("Annual Information Statement" in b for b in bodies)


def test_missing_attachment_bytes_is_an_error(synth_client, tmp_path):
    box_path = tmp_path / "mail"
    with_key_removed = {k: v for k, v in FAKE_PDFS.items() if not k.startswith("Form16")}
    try:
        write_client_maildir(synth_client, box_path, pdfs=with_key_removed)
    except FileNotFoundError:
        return
    raise AssertionError("expected FileNotFoundError for a missing attachment")
