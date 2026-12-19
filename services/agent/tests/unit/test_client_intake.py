"""Real client PDF vault, password/scanned PDF handling, and multi-page parsing."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader, PdfWriter
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Table

from niti.api.app import AppContext, create_app
from niti.approvals.policy import ActionClass, Policy
from niti.approvals.queue import AsyncApprovalGate
from niti.config import config_dir
from niti.llm.hardware import HardwareInfo
from niti.llm.models import load_catalog
from niti.security.auth import PartnerAuthStore, SessionAuthManager
from niti.tools.outbox_sender import FakeSmtp
from niti.tools.parsers.ais import parse_ais_text
from niti.tools.parsers.bank import parse_bank_pdf
from niti.tools.parsers.form16 import parse_form16_text
from niti.tools.pdf import PdfEncryptedError, PdfValidationError, extract_text, validate_pdf_bytes
from niti.tools.wiring import Services, build_default_registry


def _make_text_pdf(path: Path, lines: list[str]) -> None:
    c = canvas.Canvas(str(path), pagesize=letter)
    y = 740
    for line in lines:
        c.drawString(48, y, line)
        y -= 18
    c.save()


def _encrypt_pdf(src: Path, dest: Path, password: str) -> None:
    reader = PdfReader(str(src))
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)
    writer.encrypt(password)
    with dest.open("wb") as fh:
        writer.write(fh)


def test_validate_pdf_bytes_rejects_fake_and_empty() -> None:
    with pytest.raises(PdfValidationError):
        validate_pdf_bytes(b"")
    with pytest.raises(PdfValidationError, match="%PDF-"):
        validate_pdf_bytes(b"not a pdf at all")
    validate_pdf_bytes(b"%PDF-1.4\n%%EOF\n")


def test_encrypted_pdf_requires_password_and_redacts_in_audit(tmp_path: Path) -> None:
    plain = tmp_path / "clients" / "mehta" / "docs" / "Form16_Mehta.pdf"
    plain.parent.mkdir(parents=True)
    _make_text_pdf(plain, ["Employer Name: Acme Pvt Ltd"])
    locked = plain.parent / "Form16_Locked.pdf"
    _encrypt_pdf(plain, locked, "SECRET123")

    with pytest.raises(PdfEncryptedError):
        extract_text(locked)
    with pytest.raises(PdfEncryptedError):
        extract_text(locked, password="WRONG")
    assert "Acme Pvt Ltd" in extract_text(locked, password="SECRET123")

    services = Services.create(
        db_path=tmp_path / "niti.db",
        calendar_path=tmp_path / "cal.ics",
        excel_out_dir=tmp_path / "excel",
        audit_path=tmp_path / "audit.jsonl",
        samples_dir=tmp_path / "samples",
    )
    reg = build_default_registry(services)
    result = reg.run("pdf.extract", {"path": str(locked), "password": "SECRET123"})
    assert result.ok is True
    assert "SECRET123" not in (tmp_path / "audit.jsonl").read_text(encoding="utf-8")


def test_tier2_real_world_synonyms_parse() -> None:
    f16_text = "\n".join(
        [
            "Name of the Deductor: Bharat Corp Ltd",
            "PAN of the Deductor: ABCDE1234F",
            "TAN of the Deductor: ABCD12345E",
            "Name of the Employee: Priya Nair",
            "PAN of the Employee: PQRST5678G",
            "Financial Year: 2025-26",
            "Salary as per provisions contained in section 17(1): ₹12,50,000.00",
            "Total amount of tax deducted: INR 95,000.40",
        ]
    )
    f16 = parse_form16_text(f16_text)
    assert f16.gross_salary == 1_250_000
    assert f16.tds_deposited == 95_000

    ais_text = "\n".join(
        [
            "Permanent Account Number: PQRST5678G",
            "Name of Assessee: Priya Nair",
            "FY: 2025-26",
            "Gross Salary (TDS-192): ₹12,50,000",
            "Interest from Savings Bank: ₹14,200.00",
        ]
    )
    ais = parse_ais_text(ais_text)
    assert ais.savings_interest == 14_200


def test_multi_page_bank_statement_merges_all_tables(tmp_path: Path) -> None:
    pdf_path = tmp_path / "bank.pdf"
    doc = SimpleDocTemplate(str(pdf_path), pagesize=letter)
    header = [
        ["Bank Name: Demo Bank", "", "", "", "", ""],
        ["Account Holder: Priya Nair", "", "", "", "", ""],
        ["Account Number: XXXX9999", "", "", "", "", ""],
        ["Period: 01/04/2025 to 31/03/2026", "", "", "", "", ""],
        ["Opening Balance: Rs. 10,000", "", "", "", "", ""],
    ]
    from reportlab.lib import colors
    from reportlab.platypus import TableStyle

    rows = [["Date", "Narration", "Ref", "Debit", "Credit", "Balance"]]
    for i in range(1, 50):
        rows.append(
            [
                f"{(i % 28) + 1:02d}/05/2025",
                f"INT CREDIT {i}",
                f"REF{i}",
                "",
                "100",
                str(10000 + i * 100),
            ]
        )

    def draw_header(c: canvas.Canvas, _doc: object) -> None:
        if c.getPageNumber() == 1:
            y = 770
            for line in (
                "Bank Name: Demo Bank",
                "Account Holder: Priya Nair",
                "Account Number: XXXX9999",
                "Period: 01/04/2025 to 31/03/2026",
                "Opening Balance: Rs. 10,000",
            ):
                c.drawString(48, y, line)
                y -= 12

    _ = header
    table = Table(rows, repeatRows=1)
    table.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.black)]))
    doc.build([table], onFirstPage=draw_header)
    parsed = parse_bank_pdf(pdf_path)
    assert len(parsed.transactions) == 49


def test_client_upload_and_path_traversal_guard(tmp_path: Path) -> None:
    samples = tmp_path / "samples"
    samples.mkdir()
    services = Services.create(
        db_path=tmp_path / "niti.db",
        calendar_path=tmp_path / "cal.ics",
        excel_out_dir=tmp_path / "excel",
        audit_path=tmp_path / "audit.jsonl",
        samples_dir=samples,
    )
    pin_store = PartnerAuthStore(tmp_path / "auth.json")
    pin_store.setup_pin("1234")
    auth = SessionAuthManager(pin_store, session_token="tok-123")
    ctx = AppContext(
        services=services,
        registry=build_default_registry(services),
        llm=object(),  # type: ignore[arg-type]
        policy=Policy(default_class=ActionClass.AUTO, rules=[]),
        gate=AsyncApprovalGate(),
        smtp=FakeSmtp(),
        connectivity=lambda: _async_false(),
        hardware=lambda: HardwareInfo(os="linux", cpu="x", total_ram_gb=8.0),
        catalog=load_catalog(config_dir() / "models.yaml"),
        auth=auth,
    )
    headers = {"X-Niti-Session-Token": "tok-123"}
    with TestClient(create_app(ctx)) as client:
        created = client.post(
            "/clients",
            json={"client_id": "mehta_2026", "display_name": "Mehta & Co", "pan": "ABCDE1234F"},
            headers=headers,
        )
        assert created.status_code == 200

        bad_id = client.post(
            "/clients",
            json={"client_id": "../evil", "display_name": "Bad"},
            headers=headers,
        )
        assert bad_id.status_code == 422

        bad_pdf = client.post(
            "/clients/mehta_2026/documents?doc_type=form16&filename=fake.pdf",
            content=b"not a pdf",
            headers=headers,
        )
        assert bad_pdf.status_code == 400

        ok_pdf = client.post(
            "/clients/mehta_2026/documents?doc_type=form16&filename=f16.pdf",
            content=b"%PDF-1.4\n%%EOF\n",
            headers=headers,
        )
        assert ok_pdf.status_code == 200
        docs = client.get("/clients/mehta_2026/documents", headers=headers).json()
        assert len(docs) == 1
        assert services.resolve_allowed_pdf(docs[0]["stored_path"]).is_file()


async def _async_false() -> bool:
    return False
