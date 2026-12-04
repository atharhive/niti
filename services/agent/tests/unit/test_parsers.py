"""Parsers: rendered sample PDFs must parse back into their exact GroundTruth.

The goldens are not committed binaries — the session fixture renders the
synthetic client fresh (deterministic), then the parser must round-trip it.
"""

from __future__ import annotations

import pytest

from niti.domain import BankStatementData, Form16Data, GroundTruth
from niti.synth.render import render_ais_pdf, render_bank_pdf, render_form16_pdf
from niti.synth.spec import build_client
from niti.tools.parsers import ParseError
from niti.tools.parsers.ais import parse_ais_pdf
from niti.tools.parsers.bank import parse_bank_pdf
from niti.tools.parsers.form16 import parse_form16_pdf

CLIENTS = [build_client(index=1, seed=2026), build_client(index=9, seed=2026)]


@pytest.fixture(scope="module")
def rendered(tmp_path_factory):
    """Render client_01 (clean demo) and client_09 (planted salary mismatch)."""
    out = {}
    for gt in CLIENTS:
        d = tmp_path_factory.mktemp(gt.client.client_id)
        name = gt.client.name.replace(" ", "_")
        f16, bnk, ais = (d / f"Form16_{name}.pdf", d / f"Bank_{name}.pdf", d / f"AIS_{name}.pdf")
        render_form16_pdf(gt, f16)
        render_bank_pdf(gt, bnk)
        render_ais_pdf(gt, ais)
        out[gt.client.client_id] = (gt, f16, bnk, ais)
    return out


class TestForm16Parser:
    @pytest.mark.parametrize("client_id", ["client_01", "client_09"])
    def test_round_trips_ground_truth(self, rendered, client_id: str) -> None:
        gt: GroundTruth
        gt, f16, _, _ = rendered[client_id]
        assert parse_form16_pdf(f16) == gt.form16

    def test_missing_field_raises_helpful_error(self, tmp_path) -> None:
        from niti.tools.parsers.form16 import parse_form16_text

        complete_except_gross = "\n".join(
            [
                "Employer Name: TEST Infosystems Pvt Ltd",
                "Employer PAN: TESTA1234A",
                "Employer TAN: TEST56789A",
                "Employee Name: TEST Alpha Sharma",
                "Employee PAN: TESTP0001X",
                "Financial Year: 2025-26",
                "Exempt Allowances: Rs. 60,000",
            ]
        )
        with pytest.raises(ParseError) as exc_info:
            parse_form16_text(complete_except_gross)
        assert exc_info.value.field == "Gross Salary"


class TestAISParser:
    @pytest.mark.parametrize("client_id", ["client_01", "client_09"])
    def test_round_trips_ground_truth(self, rendered, client_id: str) -> None:
        gt: GroundTruth
        gt, _, _, ais = rendered[client_id]
        assert parse_ais_pdf(ais) == gt.ais


class TestBankParser:
    @pytest.mark.parametrize("client_id", ["client_01", "client_09"])
    def test_round_trips_ground_truth(self, rendered, client_id: str) -> None:
        gt: GroundTruth
        gt, _, bnk, _ = rendered[client_id]
        parsed: BankStatementData = parse_bank_pdf(bnk)
        assert parsed == gt.bank

    def test_every_txn_has_a_ref_and_one_side(self, rendered) -> None:
        _gt, _, bnk, _ = rendered["client_01"]
        for txn in parse_bank_pdf(bnk).transactions:
            assert txn.ref.startswith("TXN")
            assert bool(txn.debit) != bool(txn.credit)


class TestForm16DataHelper:
    def test_net_taxable_salary_is_pure_arithmetic(self) -> None:
        gt = build_client(index=1, seed=2026)
        f: Form16Data = gt.form16
        assert f.net_taxable_salary == f.gross_salary - f.allowances_exempt - f.perquisites
