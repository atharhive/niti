"""Write a synthetic Maildir inbox for one client.

Deterministic by design: filenames are derived from the message index and
subject hash, and the on-disk bytes come straight from the EmailMessage, so
re-running the generator with the same seed produces a byte-identical inbox
(the CI samples job diffs the output). Takes attachment bytes (the CLI renders
PDFs first) so this unit stays free of reportlab.
"""

from __future__ import annotations

import hashlib
from collections.abc import Mapping
from email.message import EmailMessage
from pathlib import Path

from niti.domain import GroundTruth


def _deterministic_key(index: int, subject: str) -> str:
    digest = hashlib.sha1(subject.encode()).hexdigest()[:10]
    return f"{index:03d}.{digest}.niti"


def write_client_maildir(gt: GroundTruth, box_path: Path, pdfs: Mapping[str, bytes]) -> None:
    """Create <box_path> as a Maildir with one message per EmailSpec."""
    for sub in ("cur", "new", "tmp"):
        (box_path / sub).mkdir(parents=True, exist_ok=True)
    for index, spec in enumerate(gt.emails, start=1):
        msg = EmailMessage()
        msg["From"] = spec.from_addr
        msg["To"] = gt.client.email
        msg["Subject"] = spec.subject
        msg.set_content(spec.body)
        for name in spec.attachment_names:
            data = pdfs.get(name)
            if data is None:
                raise FileNotFoundError(f"no rendered PDF for attachment {name!r}")
            msg.add_attachment(data, maintype="application", subtype="pdf", filename=name)
        if msg.is_multipart():
            # Multipart boundaries are random by default; pin them so the
            # regenerated inbox is byte-identical (CI diffs the samples).
            msg.set_boundary(_deterministic_key(index, spec.subject))
        target = box_path / "new" / _deterministic_key(index, spec.subject)
        target.write_bytes(msg.as_bytes())
