"""Excel computation builder (openpyxl): the sheet a junior CA would build by hand.

Three worksheets: Computation (identity + income heads), Regime Comparison
(new vs old with the recommendation), Mismatches (red-highlighted findings).
Every workbook is stamped DRAFT FOR CA REVIEW.
"""

from __future__ import annotations

import logging
import subprocess
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.worksheet.worksheet import Worksheet

from niti.domain import Form16Data, Mismatch
from niti.formatting import format_inr
from niti.tools.tax.compute import TaxComputation

logger = logging.getLogger(__name__)

# Indian lakh/crore grouping (literal escaped commas in the format string)
INDIAN_FORMAT = "[>=10000000]##\\,##\\,##\\,##0;[>=100000]##\\,##\\,##0;#,##0"
BOLD = Font(bold=True)
RED_FILL = PatternFill(start_color="FFFF0000", end_color="FFFF0000", fill_type="solid")


def _label_value(sheet: Worksheet, row: int, label: str, value: int | str) -> None:
    sheet.cell(row=row, column=1, value=label)
    cell = sheet.cell(row=row, column=2, value=value)
    if isinstance(value, int):
        cell.number_format = INDIAN_FORMAT


def build_computation_workbook(
    client_name: str,
    client_pan: str,
    form16: Form16Data,
    comp: TaxComputation,
    mismatches: list[Mismatch],
    out: Path,
) -> Path:
    """Write the computation workbook for one client. Returns the path."""
    wb = Workbook()
    f = form16

    comp_sheet = wb.active
    assert comp_sheet is not None
    comp_sheet.title = "Computation"
    comp_sheet["A1"] = "Income from Salary — FY 2025-26 · DRAFT FOR CA REVIEW"
    comp_sheet["A1"].font = BOLD

    rows: list[tuple[str, int | str]] = [
        ("Client", client_name),
        ("PAN", client_pan),
        ("Assessment Year", comp.assessment_year),
        ("Gross Salary", f.gross_salary),
        ("Exempt Allowances (less)", f.allowances_exempt),
        ("Perquisites (less)", f.perquisites),
        ("Income from Other Sources", f.income_from_other_sources),
        ("Deduction 80C (old regime)", f.deductions.section_80c),
        ("Deduction 80D (old regime)", f.deductions.section_80d),
    ]
    for offset, (label, value) in enumerate(rows, start=3):
        _label_value(comp_sheet, offset, label, value)

    cmp_sheet = wb.create_sheet("Regime Comparison")
    cmp_sheet.append(
        ["Regime", "Taxable Income", "Slab Tax", "Surcharge", "Rebate", "Cess", "Total Tax"]
    )
    for cell in cmp_sheet[1]:
        cell.font = BOLD
    for regime in (comp.new, comp.old):
        cmp_sheet.append(
            [
                regime.regime,
                regime.taxable_income,
                regime.slab_tax,
                regime.surcharge,
                regime.rebate,
                regime.cess,
                regime.total_tax,
            ]
        )
        for column in range(2, 8):
            cmp_sheet.cell(row=cmp_sheet.max_row, column=column).number_format = INDIAN_FORMAT
    cmp_sheet.append([])
    cmp_sheet.append(
        [
            f"Recommended regime: {comp.recommended_regime} "
            f"(saves Rs. {format_inr(abs(comp.new.total_tax - comp.old.total_tax))})"
        ]
    )

    mm_sheet = wb.create_sheet("Mismatches")
    mm_sheet.append(["Field", "Values", "Difference", "Severity", "Likely Reason"])
    for cell in mm_sheet[1]:
        cell.font = BOLD
    if not mismatches:
        mm_sheet.append(["No mismatches found — sources reconciled."])
    for m in mismatches:
        values = " · ".join(f"{src}: Rs. {format_inr(v)}" for src, v in m.values.items())
        mm_sheet.append([m.field, values, m.difference, m.severity.value, m.likely_reason])
        diff_cell = mm_sheet.cell(row=mm_sheet.max_row, column=3)
        diff_cell.number_format = INDIAN_FORMAT
        diff_cell.fill = RED_FILL

    wb.save(out)
    return out


def open_on_screen(path: Path) -> None:
    """Open the workbook in the system viewer (laptop demo; no-op elsewhere)."""
    try:
        subprocess.Popen(["xdg-open", str(path)])
    except FileNotFoundError:
        logger.info("xdg-open not available on this machine; not opening %s", path)
