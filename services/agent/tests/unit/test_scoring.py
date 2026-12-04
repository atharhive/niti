"""Eval scoring: pure functions over per-client results (F9).

The harness measures the deterministic pipeline (parse -> reconcile), which
runs anywhere; the laptop run adds end-to-end agent timing.
"""

from __future__ import annotations

import math

import pytest

from niti.eval.scoring import (
    EvalClientResult,
    field_accuracy,
    minutes_per_client,
    precision_recall,
    render_report,
)


def result(
    client_id: str,
    planted: list[str],
    detected: list[str],
    parsers_ok: bool = True,
    seconds: float = 10.0,
) -> EvalClientResult:
    return EvalClientResult(
        client_id=client_id,
        planted_fields=planted,
        detected_fields=detected,
        parsers_exact=parsers_ok,
        seconds=seconds,
    )


class TestPrecisionRecall:
    def test_perfect_detection(self) -> None:
        results = [result("a", ["savings_interest"], ["savings_interest"]), result("b", [], [])]
        precision, recall = precision_recall(results)
        assert precision == 1.0 and recall == 1.0

    def test_missed_mismatch_lowers_recall(self) -> None:
        results = [result("a", ["tds_totals"], [])]
        precision, recall = precision_recall(results)
        assert recall == 0.0
        assert math.isnan(precision) or precision == 0.0  # nothing detected at all

    def test_false_positive_lowers_precision(self) -> None:
        results = [result("a", ["tds_totals"], ["tds_totals", "salary_income"])]
        precision, recall = precision_recall(results)
        assert precision == pytest.approx(0.5)
        assert recall == 1.0

    def test_empty_eval_is_safe(self) -> None:
        precision, recall = precision_recall([])
        assert precision == 0.0 and recall == 0.0


class TestFieldAccuracy:
    def test_all_exact(self) -> None:
        results = [result("a", [], [], parsers_ok=True), result("b", [], [], parsers_ok=True)]
        assert field_accuracy(results) == 1.0

    def test_partial(self) -> None:
        results = [result("a", [], [], True), result("b", [], [], False)]
        assert field_accuracy(results) == pytest.approx(0.5)


class TestTiming:
    def test_minutes_per_client(self) -> None:
        results = [result("a", [], [], seconds=60.0), result("b", [], [], seconds=120.0)]
        assert minutes_per_client(results) == pytest.approx(1.5)


class TestReport:
    def test_report_has_the_demo_line(self) -> None:
        results = [result("client_01", ["savings_interest"], ["savings_interest"])]
        report = render_report(results, manual_estimate_minutes=45)
        assert "1 client" in report
        assert "1/1 planted mismatches caught" in report
        assert "100% fields correct" in report
        assert "vs ~45 min manually" in report

    def test_report_contains_a_chart(self) -> None:
        results = [
            result("client_01", [], [], seconds=0.5),
            result("client_02", [], [], seconds=1.5),
        ]
        report = render_report(results, manual_estimate_minutes=45)
        assert "```" in report  # the ascii bar chart block
        assert "client_02" in report

    def test_report_flags_imperfect_detection(self) -> None:
        results = [result("client_05", ["tds_totals"], [])]
        report = render_report(results, manual_estimate_minutes=45)
        assert "0/1 planted mismatches caught" in report
