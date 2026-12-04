"""PDF renderers for the synthetic sample documents (Form 16, AIS, bank statement).

reportlab + pdfplumber are pure-python; rendering 20 synthetic clients is
light enough for CI. Every document is stamped SYNTHETIC.
"""

from __future__ import annotations

import html
from pathlib import Path

from reportlab import rl_config
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Flowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from niti.domain import GroundTruth
from niti.formatting import format_inr

# Byte-deterministic PDFs: no embedded timestamps. The CI samples job diffs
# the regenerated output against the committed samples. Must be set before any
# document is built (reportlab reads it at build time).
rl_config.invariant = 1

_TITLE = ParagraphStyle("niti-title", parent=getSampleStyleSheet()["Title"], fontSize=13)
_BODY = ParagraphStyle(
    "niti-body", parent=getSampleStyleSheet()["BodyText"], fontSize=10, leading=14
)
_HEADER = ParagraphStyle("niti-header", parent=getSampleStyleSheet()["Heading2"], fontSize=11)


def _doc(out: Path, title: str) -> SimpleDocTemplate:
    return SimpleDocTemplate(str(out), pagesize=A4, title=title, author="niti-synth")


def _para(text: str) -> Paragraph:
    return Paragraph(html.escape(text), _BODY)


def render_form16_pdf(gt: GroundTruth, out: Path) -> None:
    f = gt.form16
    story: list[Flowable] = [
        Paragraph(html.escape("FORM 16 (SYNTHETIC SAMPLE — NOT A REAL DOCUMENT)"), _TITLE),
        Spacer(1, 10),
        Paragraph("PART A — DEDUCTOR AND DEDUCTEE", _HEADER),
        Spacer(1, 4),
    ]
    lines: list[str | Paragraph] = [
        f"Employer Name: {f.employer_name}",
        f"Employer PAN: {f.employer_pan}",
        f"Employer TAN: {f.employer_tan}",
        f"Employee Name: {f.employee_name}",
        f"Employee PAN: {f.employee_pan}",
        f"Financial Year: {f.financial_year}",
        Paragraph("PART B — INCOME DETAILS", _HEADER),
        f"Gross Salary: Rs. {format_inr(f.gross_salary)}",
        f"Exempt Allowances: Rs. {format_inr(f.allowances_exempt)}",
        f"Perquisites: Rs. {format_inr(f.perquisites)}",
        f"Income from Other Sources: Rs. {format_inr(f.income_from_other_sources)}",
        Paragraph("CHAPTER VI-A DEDUCTIONS", _HEADER),
        f"Deduction 80C: Rs. {format_inr(f.deductions.section_80c)}",
        f"Deduction 80CCD(1B): Rs. {format_inr(f.deductions.section_80ccd1b)}",
        f"Deduction 80D: Rs. {format_inr(f.deductions.section_80d)}",
        f"Deduction 80TTA: Rs. {format_inr(f.deductions.section_80tta)}",
        Paragraph("TAX DEDUCTED AT SOURCE", _HEADER),
        f"TDS Deposited: Rs. {format_inr(f.tds_deposited)}",
    ]
    for item in lines:
        story.append(item if isinstance(item, Paragraph) else _para(item))
        story.append(Spacer(1, 2))
    _doc(out, "Form 16 (synthetic)").build(story)


def render_ais_pdf(gt: GroundTruth, out: Path) -> None:
    a = gt.ais
    story = [
        Paragraph(html.escape("ANNUAL INFORMATION STATEMENT (SYNTHETIC SAMPLE)"), _TITLE),
        Spacer(1, 10),
        _para(f"PAN: {a.pan}"),
        _para(f"Name: {a.name}"),
        _para(f"Financial Year: {a.financial_year}"),
        Spacer(1, 6),
        _para(f"Salary Income (as reported): Rs. {format_inr(a.salary_income)}"),
        _para(f"Savings Bank Interest: Rs. {format_inr(a.savings_interest)}"),
        _para(f"Fixed Deposit Interest: Rs. {format_inr(a.fd_interest)}"),
        _para(f"Dividends: Rs. {format_inr(a.dividends)}"),
        _para(f"Total TDS/TCS: Rs. {format_inr(a.tds_totals)}"),
    ]
    _doc(out, "AIS (synthetic)").build(story)


def render_bank_pdf(gt: GroundTruth, out: Path) -> None:
    b = gt.bank
    header_rows = [["Date", "Narration", "Ref", "Debit", "Credit", "Balance"]]
    body_rows = [
        [
            t.date.strftime("%d/%m/%Y"),
            t.narration,
            t.ref,
            f"Rs. {format_inr(t.debit)}" if t.debit else "-",
            f"Rs. {format_inr(t.credit)}" if t.credit else "-",
            f"Rs. {format_inr(t.balance)}",
        ]
        for t in b.transactions
    ]
    table = Table(header_rows + body_rows, hAlign="LEFT")
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eef2f7")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cccccc")),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    story = [
        Paragraph(html.escape("ACCOUNT STATEMENT (SYNTHETIC SAMPLE)"), _TITLE),
        Spacer(1, 8),
        _para(f"Bank Name: {b.bank_name}"),
        _para(f"Account Holder: {b.account_holder}"),
        _para(f"Account Number: {b.account_number_masked}"),
        _para(
            f"Period: {b.period_from.strftime('%d/%m/%Y')} to {b.period_to.strftime('%d/%m/%Y')}"
        ),
        _para(f"Opening Balance: Rs. {format_inr(b.opening_balance)}"),
        Spacer(1, 8),
        table,
    ]
    _doc(out, "Bank statement (synthetic)").build(story)
