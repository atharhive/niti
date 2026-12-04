"""Indian number formatting: lakh/crore grouping, both directions.

Used by the PDF renderers, the parsers, the Excel builder and (mirrored in TS)
by the frontend. Pure functions (ADR-0004 applies to these too).
"""

from __future__ import annotations

import pytest

from niti.formatting import format_inr, parse_inr


class TestFormatInr:
    @pytest.mark.parametrize(
        ("amount", "expected"),
        [
            (0, "0"),
            (500, "500"),
            (1_000, "1,000"),
            (14_200, "14,200"),
            (1_00_000, "1,00,000"),
            (1_50_000, "1,50,000"),
            (12_40_000, "12,40,000"),
            (1_00_00_000, "1,00,00,000"),
        ],
    )
    def test_lakh_crore_grouping(self, amount: int, expected: str) -> None:
        assert format_inr(amount) == expected


class TestParseInr:
    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("0", 0),
            ("14,200", 14_200),
            ("Rs. 12,40,000", 12_40_000),
            ("INR 1,00,00,000", 1_00_00_000),
            (" 1,000 ", 1_000),
        ],
    )
    def test_parses_indian_grouping(self, text: str, expected: int) -> None:
        assert parse_inr(text) == expected

    def test_rejects_garbage(self) -> None:
        with pytest.raises(ValueError):
            parse_inr("twelve thousand")

    def test_rejects_empty(self) -> None:
        with pytest.raises(ValueError):
            parse_inr("Rs.")

    def test_round_trip(self) -> None:
        for amount in (0, 999, 14_200, 12_40_000, 1_00_00_000):
            assert parse_inr(format_inr(amount)) == amount
