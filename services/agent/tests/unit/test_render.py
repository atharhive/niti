"""PDF renderers: a rendered sample must actually contain its figures as text.

pdfplumber reads the generated PDF back — this proves the artifacts a CA-style
demo would hold are machine-readable, and gives the parsers their target.
"""

from __future__ import annotations

import pdfplumber

from niti.synth.render import render_ais_pdf, render_bank_pdf, render_form16_pdf


def _text(path) -> str:
    with pdfplumber.open(path) as pdf:
        return "\n".join(page.extract_text() or "" for page in pdf.pages)


class TestForm16Rendering:
    def test_contains_identifiers(self, ground_truth, tmp_path):
        out = tmp_path / "Form16.pdf"
        render_form16_pdf(ground_truth, out)
        text = _text(out)
        assert "Employee PAN: TESTP0001X" in text
        assert "Employer TAN: TEST56789A" in text
        assert "TEST Alpha Sharma" in text

    def test_contains_indian_formatted_figures(self, ground_truth, tmp_path):
        out = tmp_path / "Form16.pdf"
        render_form16_pdf(ground_truth, out)
        text = _text(out)
        assert "Gross Salary: Rs. 12,40,000" in text
        assert "TDS Deposited: Rs. 42,000" in text


class TestAISRendering:
    def test_contains_income_sections(self, ground_truth, tmp_path):
        out = tmp_path / "AIS.pdf"
        render_ais_pdf(ground_truth, out)
        text = _text(out)
        assert "Salary Income (as reported): Rs. 12,40,000" in text
        assert "Savings Bank Interest: Rs. 14,200" in text
        assert "Total TDS/TCS: Rs. 42,000" in text


class TestBankRendering:
    def test_contains_transaction_rows(self, ground_truth, tmp_path):
        out = tmp_path / "Bank.pdf"
        render_bank_pdf(ground_truth, out)
        text = _text(out)
        assert "SALARY CREDIT APR" in text
        assert "INT.CREDIT Q1 SB-INT" in text
        assert "Account Number: XXXXX8841" in text

    def test_contains_formatted_amounts(self, ground_truth, tmp_path):
        out = tmp_path / "Bank.pdf"
        render_bank_pdf(ground_truth, out)
        text = _text(out)
        assert "Rs. 1,03,000" in text  # first salary credit


def test_rendering_is_byte_deterministic(ground_truth, tmp_path):
    """CI regenerates samples and diffs them: same input must mean same bytes."""
    a, b = tmp_path / "a.pdf", tmp_path / "b.pdf"
    render_form16_pdf(ground_truth, a)
    render_form16_pdf(ground_truth, b)
    assert a.read_bytes() == b.read_bytes()
