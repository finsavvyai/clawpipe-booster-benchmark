# ClawPipe Booster Benchmark — Methodology v1.1

**Original lock: 2026-05-04 (v1.0). Plan-alignment update: 2026-05-30 (v1.1).**
**Pre-registered.** Results published per this methodology, regardless of outcome.

## What changed in v1.1

v1.1 aligns the methodology vocabulary with the combined product plan at
`clawpipe/docs/ClawPipe_Combined_Product_Capability_Validation_Marketing_Plan.md`
sections 13 (Booster Benchmark Plan), 27 (Two-Week Execution, Track A), and
29 (Success Metrics, Technical). No quality bar was lowered. Changes:

1. Baselines are now also referenced by the plan §13 names (`raw`,
   `provider-cache`, `gateway-cache`, `clawpipe-full`). The original
   letter codes (`A`, `B`, `C`, `D`) are preserved as a back-compat alias
   on every emitted row (`baseline_letter` field). See
   `bench/types.ts` (`BASELINE_LETTERS`).
2. Bucket B (SaaS chatbot + RAG) was empty in v1.0 because LMSYS-Chat-1M
   requires HuggingFace research-use terms acceptance. v1.1 adds a
   hand-authored 120-prompt corpus at
   `corpora/b/handauthored-chatbot.jsonl` (built by
   `scripts/build-chatbot-b.ts`) so the harness exercises all three
   buckets without waiting on HF approval. The hand-authored share is
   reported per bucket in `summary.md`. Real-mode runs with `HF_TOKEN`
   should pull lmsys to reach the 5,000-prompt target.
3. The benchmark now ships a mock mode (`npm run bench:mock`) that uses
   deterministic fixtures (`baselines/mock-fixtures.ts`) for the provider
   responses. **Every row produced in mock mode carries `mock: true`.**
   Mock-mode rows MUST NOT be cited as real measurements. The provider
   call fallback in `baselines/clawpipe-full.ts` switches between the
   fixture (mock) and the real `provider-cache` baseline (real) using
   the `mock` flag on the call, so an apples-to-apples comparison is
   guaranteed against the residual Booster traffic.
4. The `clawpipe-full` baseline now imports `Booster` from the local
   `clawpipe-ai` package (`file:../clawpipe/sdk`) and uses **all 29
   default rule packs** from `sdk/src/booster.ts` constructor
   (`coreRules` … `financeExtraRules`). The local probe at the
   2026-05-30 SDK build reports `booster.ruleCount === 246` (see
   `baselines/baselines.test.ts > "SDK exposes >100 default rules"`).
5. The JSONL row schema is now formally defined in `bench/types.ts`
   (`BenchRow`). Every row self-describes its bucket, baseline,
   provider, model, token counts, USD cost, latency, cache and skip
   booleans, quality verdict, and timestamp. Schema version 1.0.0 is
   stamped on every row.

## Why this document exists

Every gateway in the LLM cost-optimization space claims a cost-reduction
percentage. Almost none publish how they got the number. This benchmark
rests on a single claim: the Booster stage can deterministically skip a
measurable fraction of LLM API calls **without quality regression and
on top of provider-side prompt caching**. The methodology is locked
before the runs so the result cannot be reverse-engineered from the
analysis.

## Hypothesis

**H1.** On Bucket A (agent / coding traffic) the `clawpipe-full`
baseline achieves a cost-reduction delta of **≥25%** over the
`provider-cache` baseline (provider with prompt caching enabled), with
a quality regression rate of **<2%**.

**Null hypothesis.** Delta < 10%, OR regression rate > 2% on any bucket
where skip rate is reported.

If H1 holds, ClawPipe commits per plan §13 / §30. If the null holds,
ClawPipe ships `@clawpipe/booster` as a library only or stops as a
standalone gateway. See [`DECISION-RULE.md`](DECISION-RULE.md). This
binding is set before any real-mode result is observed.

## What "skip" means, precisely

A request enters the Booster. If a deterministic rule matches with high
confidence (≥99% precision against a labeled validation set), the
response is computed locally — no provider API call, no tokens billed.
The skip is recorded with: rule identifier (currently logged as
`unknown-rule` because the public `Booster.tryResolve` API does not
expose which rule matched; this is a known reporting gap and is tracked
in STATUS.md), input hash via prompt id, and computation time in
milliseconds.

Cache and routing savings on top of the skip are reported on the
`clawpipe-full` baseline; they are also implicitly present in the
`provider-cache` and `gateway-cache` baselines for fair comparison. The
headline number is the cost-per-1K-requests delta between
`clawpipe-full` and `provider-cache`.

## The four baselines

| Plan name | Letter | What it measures | Why |
|---|---|---|---|
| `raw` | **A** | Raw provider, no caching | Easy comparison; context only. Anyone quoting savings against this is comparing against a strawman. |
| `provider-cache` | **B** | Provider with prompt caching | The decision-relevant baseline. Anthropic 90% off cached / OpenAI 50% off cached / DeepSeek auto / Google systemInstruction. |
| `gateway-cache` | **C** | Cloudflare AI Gateway with caching | On-platform comparison. Free tier on the same infra ClawPipe runs on. |
| `clawpipe-full` | **D** | ClawPipe Booster + Cache + Router | The product under test. Uses `Booster` from `clawpipe-ai` (local `file:` dep). |

The reportable number is the cost delta between `clawpipe-full` and
`provider-cache` and between `clawpipe-full` and `gateway-cache`. Delta
over `raw` is reported for context only.

## Workload buckets

Skip behaviour is workload-dependent. A benchmark on a single workload
type would let us pick whichever one favors us. We pre-commit to three
buckets per plan §13, reported separately, **with no blended average**.

Bucket inventory is the source of truth at `corpora/manifest.json`.
Today (2026-05-30):

### Bucket A — agent-coding (target 5,000; got 3,478)

| Source | License | N | Status |
|---|---|---|---|
| SWE-bench_Lite | CC-BY-4.0 | 300 | Pulled 2026-05-03 |
| Aider / exercism-python | MIT | 140 | Pulled 2026-05-03 |
| MBPP train split | CC-BY-4.0 | 374 | Pulled 2026-05-03 |
| SWE-Gym (OpenHands-style) | MIT-style | 1,000 | Pulled 2026-05-03 |
| HumanEval | MIT | 164 | Pulled 2026-05-08 |
| Synthetic Claude Code-style (deterministic seed) | n/a | 1,500 | Pulled 2026-05-02 |
| **Bucket A total** | | **3,478** | 70% of target. Synth share 43%. |

Below 5,000 target. Confidence intervals are wider as a result. The
real-vs-synthetic split is reported with every per-bucket result.

### Bucket B — saas-chatbot-rag (target 5,000; got 120)

| Source | License | N | Status |
|---|---|---|---|
| LMSYS-Chat-1M | LMSYS-Chat-1M (research-use, signed) | 0 | Blocked on HF terms acceptance |
| Hand-authored chatbot/RAG (this repo) | MIT | 120 | Generated 2026-05-30 |
| **Bucket B total** | | **120** | 2.4% of target. Real-mode run with HF_TOKEN should fill the gap. |

Booster's worst case — natural language, summarization, open-ended Q&A.
Per RULE-COVERAGE.md the predicted skip rate is near zero. If the
observed skip rate looks flattering, treat it as suspicious. The
120-prompt hand-authored set is sufficient to demonstrate the worst-case
behaviour but not to publish a defensible per-bucket CI; v1.1 results
will explicitly mark Bucket B as preliminary until LMSYS lands.

### Bucket C — structured-extraction (target 5,000; got 2,500)

| Source | License | N | Status |
|---|---|---|---|
| MMLU (all 57 subjects) | MIT | 2,500 | Pulled 2026-05-02 |
| Banking77 | CC-BY-4.0 | 0 | HF rate-limited 2026-05-08, retry pending |
| Document-parsing | TBD | 0 | Source decision pending |
| **Bucket C total** | | **2,500** | 50% of target. |

## Providers tested (real mode)

| Provider | Models |
|---|---|
| OpenAI | GPT-5, GPT-5-mini |
| Anthropic | Claude Opus 4.7, Sonnet 4.6, Haiku 4.5 |
| Google | Gemini 2.5 Pro, Gemini 2.5 Flash |
| DeepSeek | DeepSeek V3 |

Eight models. Costs use published rates as of the run date (see
`baselines/types.ts` `PRICING`). No negotiated discounts, no batch API
rates, no enterprise tiers.

Plan §29 (Success Metrics, Technical) also lists Groq as a required
provider for the `bench:real` env check (`scripts/run-real.sh` and
`bench/runner.ts > assertRealModeKeys`). Groq is not in the model menu
above because the methodology v1.0 model selection was OpenAI /
Anthropic / Google / DeepSeek; the Groq env-var requirement is
reserved for follow-up Bucket A coverage of llama-family endpoints and
is enforced today only as a key-presence check, not as a billed run.

## Result JSONL schema

Every row written by `bench/runner.ts` conforms to `BenchRow` defined
in `bench/types.ts`. Schema version `1.0.0`. Field list:

| Field | Type | Notes |
|---|---|---|
| `schema` | `'1.0.0'` | bumped only with a documented diff here |
| `prompt_id` | string | matches the originating corpus row id |
| `bucket` | `'a'|'b'|'c'` | per `BUCKET_LABELS` |
| `baseline` | `'raw'|'provider-cache'|'gateway-cache'|'clawpipe-full'` | plan §13 name |
| `baseline_letter` | `'A'|'B'|'C'|'D'` | methodology v1.0 letter, derived |
| `provider` | string | provider id, or `'booster-local'` when Booster skipped |
| `model` | string | model id, or `'booster'` when Booster skipped |
| `tokens_in` | number | 0 when skipped |
| `tokens_out` | number | 0 when skipped |
| `cost_usd` | number | 0 when skipped or cache hit |
| `latency_ms` | number | end-to-end |
| `cached` | boolean | provider prompt-cache or gateway cache hit |
| `skipped` | boolean | Booster matched (clawpipe-full only) |
| `quality_pass` | `boolean|null` | null when no reference / judge-triple not run |
| `quality_method` | enum | `byte-equal`, `json-shape`, `exec`, `judge-triple`, `none` |
| `timestamp` | ISO-8601 string | row creation time |
| `source` | string | dataset / corpus row source id |
| `mock` | boolean | true in mock-mode runs only |
| `booster_rule` | string \| undefined | rule id when skipped; currently `unknown-rule` (see "What skip means") |
| `error` | string \| undefined | error text when the row failed |

## Quality validation

This is the section that determines whether the benchmark is honest.

Every skipped request should be compared against a high-capability
baseline answer for the same input. The comparison method depends on
bucket:

- **Bucket A (agent-coding)** — mixed:
  - HumanEval / MBPP: `exec` proxy in `bench/quality-eval.ts`. The
    proxy asserts (a) the candidate contains `def ` and (b) every
    function name appearing in the row's `exec_assertions` is present
    in the candidate. **This is a structural proxy, not a full execution
    pass@1.** A full pass@1 eval requires a code sandbox and is out of
    scope for the in-process harness. The proxy is documented as
    `exec-shape` in code and `exec` in the row's `quality_method`.
  - SWE-bench / SWE-Gym: byte-equality of the file-path-list output
    after `normalize()` (whitespace collapse, lowercase).
  - Synthetic codeagent: byte-equality of the deterministic expected
    value carried in the row's `reference` field.
- **Bucket B (saas-chatbot-rag)** — `judge-triple`: three independent
  LLM judges (GPT-5, Claude Opus 4.7, Gemini 2.5 Pro). Judges are
  blinded to which response came from which baseline. ≥2 of 3 disagree
  = regression. Implementation: `bench/quality.ts`. Mock mode leaves
  Bucket B `quality_pass=null` because the judges require provider
  calls.
- **Bucket C (structured-extraction)** — byte-equality of the A/B/C/D
  letter answer (MMLU) after `normalize()`. For future banking77 rows
  this would be a single-label exact match.

A skip rate of 40% with a 5% regression rate is reported as
*"skip 40%, regression 5%"* — never collapsed into a single net-savings
number. Customers can decide what regression rate they tolerate.

All judge disagreements are published in the raw output JSONL.

## Statistical rigor — Wilson 95% CI

Skip rate, cache rate, and "treatment cheaper than control" rate are all
proportions. We use the **Wilson score 95% interval**, which is more
accurate than the normal approximation at small N or extreme p — the
regime we live in until full N is collected. Reference: Brown, Cai &
DasGupta (2001), *Statistical Science 16(2)*, 101–133.

Implementation: `bench/stats.ts`:

- `wilson95(successes, n) -> {lo, hi, p, n}` — the proportion CI.
- `pairedSavingsCI(pairs)` — Wilson CI on the proportion of paired
  observations where `treatment_cost < control_cost`. Used for the
  incremental-savings metric (`clawpipe-full` vs `provider-cache`).
- `meanSavingsCI(pairs)` — normal-approx CI on the mean absolute
  savings, reported as a secondary metric.

Tests: 15 cases in `bench/stats.test.ts`, including the published
reference value for `wilson95(50, 100) = [0.4038, 0.5962]` and the
edge cases n=0, n=1, successes=n, plus `RangeError` on invalid input.

- **Sample size:** 5,000 per bucket as target; actual N per
  bucket reported with corresponding CI. Real-mode runs aim for three
  independent runs per bucket on three different days.
- **Reporting:** point estimate plus 95% CI for every metric. No
  selective reporting of best run.
- **Random seeds:** fixed (`bench/seed.txt`). Deterministic stride
  sampling (`bench/corpus-loader.ts`) ensures the same `--limit N`
  picks the same prompts on any reproduction.

## Cost calculation

Provider rates as published on each provider's pricing page on the run
date. No enterprise discounts, no batch API discounts, no negotiated
rates. A typical mid-market customer paying retail should see numbers
in the same range. See [`baselines/types.ts`](baselines/types.ts) for
the exact dollar figures.

Token counts in real mode are measured from provider response
metadata. Cached input tokens are billed at the provider's published
cached rate when the provider distinguishes them. Skipped-request cost
is $0.

Token counts in **mock mode** are derived from prompt length
(`mockProviderResponse` in `baselines/mock-fixtures.ts`) and are NOT
representative of real provider behaviour. Mock-mode rows are flagged
with `mock: true` and must not be cited as real measurements.

## Reproducibility

Everything is open. License: MIT.

```bash
git clone https://github.com/finsavvyai/clawpipe-booster-benchmark.git
cd clawpipe-booster-benchmark
npm install
npm run bench:mock         # < 30s key-free smoke; produces results/mock/*.jsonl
cp .env.example .env       # add provider keys for real mode
npm run pull:corpora       # fetch the corpora into corpora/{a,b,c}/
npm run bench:real         # full run; honors BENCH_SPEND_CAP_USD
npm run summarize          # fold JSONL outputs into results/summary.md
```

Approximate full reproduction cost: **~$80** for 4-baseline coverage
across 3 buckets and 3 days. The cap is enforced at runtime by
`BENCH_SPEND_CAP_USD` in `.env`; the runner hard-kills at 25% over cap.

## Threats to validity

We call these out before someone else does.

1. **Synthetic share in Bucket A.** 43% of Bucket A is
   deterministic-seeded synthetic traffic, intentionally rich in
   Booster's strong patterns. The real-vs-synthetic split is reported
   per bucket; reviewers should weight accordingly.
2. **Bucket B is preliminary.** Only 120 hand-authored prompts until
   LMSYS-Chat-1M is pulled. CI is wide; do not draw conclusions from
   Bucket B alone until N >= 1,000.
3. **Buckets A and C below target N.** 3,478 / 2,500 vs 5,000 each.
   CIs widen. Reported with point estimate + CI for every metric.
4. **Booster rule id not exposed.** `Booster.tryResolve()` returns the
   resolved string but not the matching rule id. `booster_rule` is
   logged as `unknown-rule`. Until the SDK exposes the matched rule
   id, per-rule attribution (J1 in the plan) cannot be produced from
   the benchmark output alone.
5. **`exec` quality method is a structural proxy.** Not full pass@1.
   The limitation is documented in `bench/quality-eval.ts` header and
   the row's `quality_method` field.
6. **Provider drift.** Provider responses change across days, model
   revisions, sampling temperature. Three runs on three days mitigate
   but do not eliminate this.
7. **Judge bias.** LLM judges have documented biases toward verbose
   responses and self-similar phrasing. Three independent judges from
   different providers reduce single-judge bias but do not eliminate
   it.
8. **Provider sample.** Eight models across four providers is a
   sample, not a census. Smaller open-weight models are not included.
9. **Distribution match.** Even with anonymized customer traces, our
   corpus may not match any specific customer's distribution.
   Per-customer benchmarking is the only way to know.
10. **Booster rule maturity.** The rule library evolves. A benchmark
    dated 2026-05 measures the 2026-05 ruleset (246 default rules at
    the SDK build used).

## What we are not claiming

- Not claiming X% reduction on every workload.
- Not claiming zero quality regression.
- Not claiming the savings replicate at every provider price point.
- Not claiming production-equivalence. Benchmark = upper bound on
  confidence.
- Not claiming mock-mode rows are real measurements. They are
  deterministic fixtures designed to exercise the harness, marked
  `mock: true` on every row.

## Update cadence

Quarterly. Each quarter the benchmark re-runs on current model versions
and a dated report is published. Old reports remain accessible at
versioned URLs. Methodology version bumps are diff-tracked.

## Public review

This methodology document is open for public comment at the GitHub
issues for this repo. Substantive critiques that change the
methodology are credited in the published benchmark.

---

*Methodology version 1.1. Plan-alignment update 2026-05-30.*
*v1.0 lock date preserved: 2026-05-04.*
*Contact: open an issue at github.com/finsavvyai/clawpipe-booster-benchmark/issues.*
