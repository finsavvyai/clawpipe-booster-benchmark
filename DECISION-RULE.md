# Decision Rule (locked 2026-05-02, reaffirmed 2026-05-30)

The point of locking this before the results is to prevent post-hoc
rationalization. Whatever Bucket A's incremental-savings number is over
`provider-cache` once the real-mode run completes, the corresponding
action below is the action.

## The rule

Matches plan §13 (Decision rule) at
`clawpipe/docs/ClawPipe_Combined_Product_Capability_Validation_Marketing_Plan.md`.

| Bucket A delta over `provider-cache` baseline | Action |
|---|---|
| **≥ 25%** | **Commit.** Six-month sprint on the agent-infrastructure cost platform. Plan §13: "Commit to agent-infra cost platform". |
| **10–25%** | **Library-first.** Ship `@clawpipe/booster` npm only. No managed gateway push. Plan §13: "Library-first strategy". |
| **< 10%** | **Do not push standalone gateway.** Salvage Booster patterns into the OSS package; stop ClawPipe as a separate paid gateway. Plan §13: "Do not push standalone gateway". |

If the number lands at 22–27, the temptation to round up is real. Do not.
The rule is the rule.

## Why `provider-cache` and not `raw`

`raw` (raw provider calls, no caching) is the easy comparison. Anyone
quoting savings against `raw` is comparing against a strawman: no
production customer runs naive raw calls in 2026 when Anthropic gives
90% off cached tokens and OpenAI gives 50% off cached input.

The Booster's contribution is the savings *on top of* what a competent
team already gets from prompt caching. That is `provider-cache`
(letter B in the methodology-v1.0 table).

## Why Bucket A is the gate

Bucket A (agent-coding traffic) is where Booster's deterministic rule
library is structurally strongest (see RULE-COVERAGE.md). If the wedge
does not show on Bucket A, it does not show anywhere. Buckets B and C
are reported separately for completeness, but the binary decision is
gated on Bucket A.

## What "incremental savings" means precisely

For each prompt id in Bucket A:

1. Run the prompt through `provider-cache` baseline (Anthropic / OpenAI
   / DeepSeek prompt caching) — record `cost_provider_cache`.
2. Run the same prompt through `clawpipe-full` baseline (Booster +
   cache + router, falling back to a `provider-cache` call when
   Booster does not skip) — record `cost_clawpipe_full`.
3. The savings for that prompt is
   `cost_provider_cache - cost_clawpipe_full`. The Bucket A
   incremental-savings percent is
   `sum(savings) / sum(cost_provider_cache) * 100`.
4. Wilson 95% CI on the *proportion of prompts where
   `cost_clawpipe_full < cost_provider_cache`* is the per-row CI
   reported alongside the percent. Normal-approx 95% CI on the mean
   per-prompt savings (`bench/stats.ts > meanSavingsCI`) is the
   secondary report.

Implementation references:

- `bench/stats.ts > pairedSavingsCI` (line 38)
- `bench/stats.ts > meanSavingsCI` (line 55)
- `bench/runner.ts` writes the per-prompt rows; the percent + CI are
  computed by `bench/summarize.ts` over the JSONL output.

## What happens after the decision

Plan §28 (90-Day Roadmap) and plan §30 (Decision Gates) describe the
day-by-day for each branch. The same gates apply here:

- **Commit branch (≥25%)**: 6-month execution per plan §28 Days
  31–60 and 61–90. Pricing per plan §17 stays at $99 Pro.
- **Library-first branch (10–25%)**: ship OSS Booster per plan §16.
  Pricing per plan §17 considers $49 Pro.
- **Do-not-push branch (<10%)**: do not push standalone gateway. The
  Booster patterns stay as a library; ClawPipe stops as a separate
  managed product.

## Pre-registration integrity

The numbers and thresholds in this file have not been changed since the
2026-05-02 lock. The 2026-05-30 reaffirmation only updates the
"why provider-cache and not raw" prose to reference the plan §13 names
(plan-named alongside the v1.0 letter codes). No threshold was moved.
No bucket weighting was changed. No exception was added.
