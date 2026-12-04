"""Pure scoring + report rendering for the eval harness.

Deterministic metrics over per-client results: planted-mismatch detection
(precision and recall), parser field accuracy, and pipeline timing.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class EvalClientResult(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    client_id: str
    planted_fields: list[str] = Field(default_factory=list)
    detected_fields: list[str] = Field(default_factory=list)
    parsers_exact: bool = False
    seconds: float = 0.0


def precision_recall(results: list[EvalClientResult]) -> tuple[float, float]:
    true_positives = sum(len(set(r.planted_fields) & set(r.detected_fields)) for r in results)
    planted_total = sum(len(r.planted_fields) for r in results)
    detected_total = sum(len(r.detected_fields) for r in results)
    recall = true_positives / planted_total if planted_total else 0.0
    precision = true_positives / detected_total if detected_total else 0.0
    return precision, recall


def field_accuracy(results: list[EvalClientResult]) -> float:
    if not results:
        return 0.0
    return sum(1 for r in results if r.parsers_exact) / len(results)


def minutes_per_client(results: list[EvalClientResult]) -> float:
    if not results:
        return 0.0
    return sum(r.seconds for r in results) / len(results) / 60.0


def render_report(results: list[EvalClientResult], manual_estimate_minutes: float) -> str:
    """Markdown report with an ASCII timing chart (F9.3)."""
    precision, recall = precision_recall(results)
    accuracy = field_accuracy(results)
    planted_total = sum(len(r.planted_fields) for r in results)
    caught = sum(len(set(r.planted_fields) & set(r.detected_fields)) for r in results)
    auto_minutes = minutes_per_client(results)

    title = "# Niti evaluation report"
    plural = "s" if len(results) != 1 else ""
    summary = f"**{len(results)} client{plural}** processed by the deterministic pipeline"
    detection = (
        f"**{caught}/{planted_total} planted mismatches caught** "
        f"(recall {recall:.0%}, precision {precision:.0%})"
    )
    fields = f"**{accuracy:.0%} fields correct** (parser output exactly matches ground truth)"
    timing = (
        f"**~{auto_minutes:.2f} min per client automatically** "
        f"vs ~{manual_estimate_minutes:.0f} min manually"
    )

    lines = [
        title,
        "",
        f"- {summary}",
        f"- {detection}",
        f"- {fields}",
        f"- {timing}",
        "",
        "## Pipeline time per client",
        "",
        "```",
    ]
    slowest = max((r.seconds for r in results), default=1.0) or 1.0
    for r in results:
        bars = "#" * max(1, round(r.seconds / slowest * 40))
        lines.append(f"{r.client_id} {bars} {r.seconds:.2f}s")
    lines += ["```", ""]
    if precision < 1.0 or recall < 1.0 or accuracy < 1.0:
        lines += [
            "## Attention needed",
            "",
            "Not all planted mismatches or fields were perfect; see per-client rows.",
        ]
    else:
        lines += ["All detections exact; all parser fields matched ground truth."]
    return "\n".join(lines) + "\n"
