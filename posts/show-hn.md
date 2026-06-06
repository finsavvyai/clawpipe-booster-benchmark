---
target_publish_date: 2026-06-13
source_data:
  - results/mock/mock-bucket-a-full-2026-06-06.jsonl
  - results/mock/mock-bucket-a-full-2026-06-06-summary.md
required_disclosures:
  - MOCK-mode placeholder run; real-mode pending operator key push (GROQ_API_KEY
    not yet provisioned, see runner.ts:74).
  - Skip rate derives from Booster.tryResolve() against the actual 3,478-prompt
    Bucket-A corpus, so the skip number itself is corpus-real even in mock mode.
  - Cost-saving deltas in mock mode are NOT meaningful: mock-mode clawpipe-full
    bypasses the provider-cache fallback path used in real mode
    (baselines/clawpipe-full.ts:84-107).
  - Buckets B and C are reported as preliminary; LMSYS-Chat-1M and banking77
    pulls still pending per corpora/manifest.json.
call_to_action:
  - Clone the repo and run `npm run bench:mock` (no keys needed; <30s).
  - File issues on methodology; the 14-day public-comment window remains open
    after the methodology v1.1 lock on 2026-05-30.
  - Watch the repo for the real-mode Bucket-A drop when GROQ_API_KEY is wired.
---

# Show HN: ClawPipe Booster benchmark — pre-registered, 4 baselines × 3 buckets, all results published

Every LLM-gateway pitch deck claims a cost-reduction percentage. Almost none
publish the methodology, the corpus, the per-prompt outputs, or the decision
rule. We locked ours before the run and we are publishing whatever the
numbers say.

Repo: github.com/finsavvyai/clawpipe-booster-benchmark
Methodology: METHODOLOGY.md (locked 2026-05-04, plan-aligned 2026-05-30)
Decision rule: DECISION-RULE.md (locked 2026-05-02, unchanged since)

## The wedge thesis

A non-trivial fraction of "LLM" traffic is deterministic at the application
layer and should never hit a provider API. Tokenize this, base64-decode that,
parse a UUID, format a datetime — none of those need a foundation model. A
deterministic rule library can resolve them locally with zero billed tokens
and sub-millisecond latency.

The benchmark is the only honest way to find out what fraction that actually
is on real workloads. Pre-register, measure, publish — even if the answer is
"not enough to justify a standalone gateway."

## What we measure, on what

Four baselines per the combined product plan §13:

- `raw` (A): provider call, no caching
- `provider-cache` (B): provider call with prompt caching (Anthropic 90% off
  cached tokens, OpenAI 50% off, DeepSeek auto)
- `gateway-cache` (C): Cloudflare AI Gateway with caching
- `clawpipe-full` (D): Booster + Cache + Router; falls back to `provider-cache`
  on miss (baselines/clawpipe-full.ts:108-132)

Three pre-registered buckets per plan §13:

- Bucket A — agent / coding (3,478 prompts: SWE-bench Lite, Aider/exercism,
  MBPP, SWE-Gym, HumanEval, deterministic-seed synthetic). 43% synthetic share,
  reported per-bucket per METHODOLOGY.md §"Real-vs-synthetic split".
- Bucket B — SaaS chatbot + RAG (120 hand-authored prompts; LMSYS-Chat-1M
  pull blocked on HF research-use terms acceptance per corpora/manifest.json).
  Preliminary — not citable as a per-bucket result until N ≥ 1,000.
- Bucket C — structured extraction (2,500 from MMLU; banking77 deferred on
  HF rate-limit per corpora/manifest.json).

The headline number is Bucket-A delta (`clawpipe-full` cost vs
`provider-cache` cost). Not vs `raw`. `raw` is a strawman in 2026.

## Decision rule (locked before the data)

Bucket-A delta over `provider-cache`:

- ≥ 25% → commit to platform (six-month sprint)
- 10–25% → ship `@clawpipe/booster` as a library only
- < 10% → do not push standalone gateway

If it lands at 22–27%, do not round. The rule is the rule.

## Bucket-A result (mock-mode placeholder; real-mode pending)

The real-mode run requires `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, and
`GROQ_API_KEY` per `bench/runner.ts:74`. The operator's vault is missing
`GROQ_API_KEY` as of the publish date. Until that key is provisioned, we
publish the mock-mode Bucket-A skip rate and explicitly mark the cost
comparison as structurally not comparable in mock mode.

From `results/mock/mock-bucket-a-full-2026-06-06-summary.md`, all 3,478
Bucket-A prompts × 4 baselines = 13,912 rows:

| Baseline | N | Skip rate (Wilson 95%) | Cache rate (Wilson 95%) |
|---|---|---|---|
| raw | 3,478 | 0.00% [0.00%, 0.11%] | 0.00% |
| provider-cache | 3,478 | 0.00% | 30.02% [28.52%, 31.56%] |
| gateway-cache | 3,478 | 0.00% | 54.95% [53.29%, 56.59%] |
| clawpipe-full | 3,478 | **8.65% [7.76%, 9.64%]** | 0.00% (fallback path skipped in mock) |

The 8.65% skip rate is corpus-real: it comes from running the actual
`Booster.tryResolve()` from the local `clawpipe-ai` SDK (commit referenced
in `package.json` `file:../clawpipe/sdk`) against the actual Bucket-A
corpus rows.

What the 8.65% skip rate would imply IF the cost comparison were also
real (it is not, in mock — see disclosure below): the upper end of the
confidence interval brushes the 10% library-first threshold. That does
not yet meet the 25% commit threshold. We are publishing the number
anyway, exactly as the pre-registration requires.

## What we cannot claim from mock mode

Mock-mode rows carry `mock: true`. Token counts come from
`mockProviderResponse()` in `baselines/mock-fixtures.ts` — they are derived
from prompt length, not real provider billing. The mock-mode
`clawpipe-full` baseline bypasses the `provider-cache` fallback used in
real mode (`baselines/clawpipe-full.ts:84-107`), so the apparent cost gap
between `clawpipe-full` and `provider-cache` in mock mode is a fixture
artifact, not a measurement.

We are not citing the mock cost-saving percentage. We will rerun in real
mode with the same JSONL schema (`bench/types.ts:30-71`) the moment the
third API key is available.

## Bucket B and C status

Bucket B: 120 hand-authored prompts. The methodology explicitly flags any
favorable Bucket-B skip rate as suspicious — natural language Q&A is
Booster's worst case (RULE-COVERAGE.md). Wide CIs; do not draw
conclusions until LMSYS lands.

Bucket C: 2,500 prompts (MMLU only; banking77 deferred). Reported, not
gating.

## What we are not claiming

- Not claiming X% reduction on every workload.
- Not claiming zero quality regression.
- Not claiming the mock-mode rows are real measurements. They are
  deterministic fixtures.
- Not claiming production-equivalence. The benchmark is an upper bound on
  confidence.

## Reproduce

```
git clone https://github.com/finsavvyai/clawpipe-booster-benchmark
cd clawpipe-booster-benchmark
npm install
npm run bench:mock          # <30s key-free smoke
# real mode requires OPENAI, ANTHROPIC, GROQ keys + ~$30 budget
npm run bench:real
```

Methodology, decision rule, and raw JSONL outputs all under MIT license.
Issues welcome; substantive critiques that change the methodology are
credited in the published benchmark per METHODOLOGY.md §"Public review".
