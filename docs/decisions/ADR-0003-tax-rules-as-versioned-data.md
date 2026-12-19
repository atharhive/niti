# ADR-0003: tax rules are versioned data, not code

Date: 2026-12-04 · Status: accepted

## Context

Income-tax slabs, rebates, cess and surcharge change almost every Finance Act.
Hard-coding them in `tax.compute` would make every budget a code change, and a
wrong number silently filed is the worst failure mode this product has.

## Decision

All fiscal parameters live in `config/tax_rules/<FY>.yaml`, loaded and validated
by `tax.rules.load_rules()`. `tax.compute` is a pure function over (inputs,
rules). Adding FY2026-27 means adding one YAML file — no code change.

## Consequences

- Every computed output can cite the rule file it used.
- Golden tests pin FY2025-26 outputs; property tests pin invariants (cess is
  4% of tax+surcharge, rebate vanishes above the income limit, marginal relief
  near the new-regime ₹12 L line).
- The YAML carries `draft_for_ca_review: true` and section references; the CA
  is the authority, Niti is the arithmetic.
- Amended 2026-12-20: all fractional rates are quoted strings in YAML and
  parsed into exact `decimal.Decimal` (`ROUND_HALF_UP` quantization per slab,
  surcharge, and cess). Raw binary `float` rates are rejected at validation time,
  and an AST test enforces zero floats in `niti/tools/tax/`.
