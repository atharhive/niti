"""Mail tool: search and read a local Maildir (the IMAP adapter's local twin)."""

from __future__ import annotations

from pathlib import Path

from niti.synth.maildir import write_client_maildir
from niti.synth.render import render_ais_pdf, render_bank_pdf, render_form16_pdf
from niti.synth.spec import build_client
from niti.tools.mail import MaildirBackend


def _mailbox(tmp_path: Path) -> Path:
    gt = build_client(index=1, seed=2026)
    name = gt.client.name.replace(" ", "_")
    pdfs = tmp_path / "pdfs"
    pdfs.mkdir()
    f16, bnk, ais = (
        pdfs / f"Form16_{name}.pdf",
        pdfs / f"Bank_{name}.pdf",
        pdfs / f"AIS_{name}.pdf",
    )
    render_form16_pdf(gt, f16)
    render_bank_pdf(gt, bnk)
    render_ais_pdf(gt, ais)
    box = tmp_path / "mail"
    write_client_maildir(gt, box, pdfs={p.name: p.read_bytes() for p in (f16, bnk, ais)})
    return box


class TestSearch:
    def test_finds_messages_by_subject(self, tmp_path: Path) -> None:
        backend = MaildirBackend(_mailbox(tmp_path))
        hits = backend.search("Form 16")
        assert len(hits) == 1
        assert hits[0].subject.startswith("Form 16")
        assert hits[0].message_id  # stable id for mail.read

    def test_search_is_case_insensitive_over_subject_and_sender(self, tmp_path: Path) -> None:
        backend = MaildirBackend(_mailbox(tmp_path))
        assert len(backend.search("statement")) >= 1

    def test_no_hits_returns_empty(self, tmp_path: Path) -> None:
        assert MaildirBackend(_mailbox(tmp_path)).search("invoice for widgets") == []


class TestRead:
    def test_reads_body_and_attachment_bytes(self, tmp_path: Path) -> None:
        backend = MaildirBackend(_mailbox(tmp_path))
        hit = backend.search("Form 16")[0]
        message = backend.read(hit.message_id)
        assert "Form 16" in message.body
        assert message.attachments
        att = message.attachments[0]
        assert att.filename == "Form16_TEST_Alpha_Sharma.pdf"
        assert att.data.startswith(b"%PDF")

    def test_unknown_message_id_raises(self, tmp_path: Path) -> None:
        import pytest

        with pytest.raises(KeyError):
            MaildirBackend(_mailbox(tmp_path)).read("does-not-exist")
