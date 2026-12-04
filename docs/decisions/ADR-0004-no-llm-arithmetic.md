# ADR-0004: the LLM never does arithmetic

Date: 2026-12-04 · Status: accepted

## Context

Small local models (qwen3:4b) hallucinate numbers. In a CA's workflow a single
wrong digit is a compliance failure. The agent must still decide *what* to
compute — that is genuinely useful model work.

## Decision

Hard rule enforced by module boundaries:

- `tools/tax/reconcile.py` and `tools/tax/compute.py` are deterministic, pure,
  property-tested Python. No model calls inside.
- The agent loop may only invoke them as tools; it receives typed results
  (Mismatch objects, TaxComputation) and may summarize/explain them in prose.
- Tool schemas expose enums and IDs, never numeric payloads to be summed by
  the model.

## Consequences

- Accuracy of every rupee figure is a code property, covered by `hypothesis`
  property tests, not a model property.
- Vision mode inherits the same rule: amounts typed into Tally come from
  validated tool outputs, never from a model's own arithmetic.
