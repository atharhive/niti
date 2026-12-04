"""Excel computation builder: the deliverable a CA would otherwise build by hand.

Asserts on cell VALUES and STYLES (never bytes): the draft-for-review label,
the regime comparison, and mismatches highlighted in red.
"""

from __future__ import annotations

import pytest
from openpyxl import load_workbook

from niti.config import config_dir
from niti.synth.spec import build_batch, build_client
from niti.tools.excel import INDIAN_FORMAT, build_computation_workbook
from niti.tools.tax.compute import TaxInputs, compute_tax
from niti.tools.tax.reconcile import reconcile
from niti.tools.tax.rules import load_rules

RULES = load_rules(config_dir() / "tax_rules" / "FY2025-26.yaml")


@pytest.fixture(scope="module")
def sharma_workbook(tmp_path_factory):
    gt = build_client(index=1, seed=2026)
    inputs = TaxInputs(
        gross_salary=gt.form16.gross_salary,
        allowances_exempt=gt.form16.allowances_exempt,
        perquisites=gt.form16.perquisites,
        income_from_other_sources=gt.form16.income_from_other_sources,
        deductions=gt.form16.deductions,
    )
    comp = compute_tax(inputs, RULES)
    mismatches = reconcile(gt.form16, gt.ais, gt.bank)
    out = tmp_path_factory.mktemp("xlsx") / "computation.xlsx"
    build_computation_workbook(gt.client.name, gt.client.pan, gt.form16, comp, mismatches, out)
    return gt, comp, mismatches, load_workbook(out)


class TestComputationSheet:
    def test_draft_label_is_prominent(self, sharma_workbook) -> None:
        _, _, _, ws = sharma_workbook
        comp_sheet = ws["Computation"]
        assert "DRAFT FOR CA REVIEW" in comp_sheet["A1"].value

    def test_client_identity_present(self, sharma_workbook) -> None:
        gt, _, _, ws = sharma_workbook
        comp_sheet = ws["Computation"]
        values = [c.value for row in comp_sheet.iter_rows() for c in row]
        assert gt.client.name in values
        assert gt.client.pan in values

    def test_income_heads_match_form16(self, sharma_workbook) -> None:
        gt, _, _, ws = sharma_workbook
        comp_sheet = ws["Computation"]
        values = [c.value for row in comp_sheet.iter_rows() for c in row]
        assert gt.form16.gross_salary in values
        assert gt.form16.income_from_other_sources in values

    def test_amounts_are_ints_with_indian_number_format(self, sharma_workbook) -> None:
        gt, _, _, ws = sharma_workbook
        comp_sheet = ws["Computation"]
        gross_cell = next(
            c for row in comp_sheet.iter_rows() for c in row if c.value == gt.form16.gross_salary
        )
        assert isinstance(gross_cell.value, int)
        assert gross_cell.number_format == INDIAN_FORMAT


class TestRegimeComparisonSheet:
    def test_both_regimes_with_totals(self, sharma_workbook) -> None:
        _, comp, _, ws = sharma_workbook
        cmp_sheet = ws["Regime Comparison"]
        values = [c.value for row in cmp_sheet.iter_rows() for c in row]
        assert "new" in values
        assert "old" in values
        assert comp.new.total_tax in values
        assert comp.old.total_tax in values

    def test_recommended_regime_marked(self, sharma_workbook) -> None:
        _, comp, _, ws = sharma_workbook
        cmp_sheet = ws["Regime Comparison"]
        values = [str(c.value) for row in cmp_sheet.iter_rows() for c in row]
        assert any(comp.recommended_regime in v and "recommended" in v.lower() for v in values)


class TestMismatchSheet:
    def test_mismatch_row_is_red(self, sharma_workbook) -> None:
        _, _, mismatches, ws = sharma_workbook
        assert len(mismatches) == 1
        mm_sheet = ws["Mismatches"]
        diff_cell = next(
            c for row in mm_sheet.iter_rows(min_row=2) for c in row if c.value == 14_200
        )
        # openpyxl wraps styles in StyleProxy on load: assert on the fill itself
        assert diff_cell.fill.fill_type == "solid"
        assert diff_cell.fill.start_color.rgb == "FFFF0000"

    def test_mismatch_field_and_reason_listed(self, sharma_workbook) -> None:
        _, _, _, ws = sharma_workbook
        mm_sheet = ws["Mismatches"]
        values = [str(c.value) for row in mm_sheet.iter_rows() for c in row]
        assert "savings_interest" in values
        assert "not declared to the employer" in " ".join(values)

    def test_clean_client_says_no_mismatches(self, tmp_path) -> None:
        batch = {gt.client.client_id: gt for gt in build_batch(seed=2026, count=20)}
        gt = batch["client_02"]
        comp = compute_tax(
            TaxInputs(
                gross_salary=gt.form16.gross_salary,
                allowances_exempt=gt.form16.allowances_exempt,
                deductions=gt.form16.deductions,
            ),
            RULES,
        )
        out = tmp_path / "clean.xlsx"
        build_computation_workbook(gt.client.name, gt.client.pan, gt.form16, comp, [], out)
        mm_sheet = load_workbook(out)["Mismatches"]
        values = [str(c.value) for row in mm_sheet.iter_rows() for c in row]
        assert any("no mismatches" in v.lower() for v in values)
