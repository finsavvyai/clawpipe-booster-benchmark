---
target_publish_date: 2026-06-13
source_data:
  - results/mock/mock-bucket-a-full-2026-06-06.jsonl
  - results/mock/mock-bucket-a-full-2026-06-06-summary.md
  - METHODOLOGY.md
  - DECISION-RULE.md
required_disclosures:
  - MOCK-mode placeholder run; cost-saving deltas are NOT real (mock fixtures
    bypass the real-mode provider-cache fallback at baselines/clawpipe-full.ts:84-107).
  - Skip rate derives from running the actual SDK Booster against the actual
    Bucket-A corpus, so it is corpus-real even in mock.
  - Buckets B and C are preliminary (N below pre-registered target).
call_to_action:
  - Read METHODOLOGY.md and file methodology issues — credited per
    public-review policy.
  - Run `npm run bench:mock` locally (<30s, no keys).
---

# Pre-registered benchmark: how much LLM traffic should never call a provider at all? (open data + code)

There is a structural question in LLM-infrastructure that no public benchmark
has answered cleanly: what fraction of "LLM" requests is actually deterministic
at the application layer, and could be resolved by a local rule library with
no provider call?

Most cost-reduction claims in the LLM-gateway space conflate three things:

1. provider prompt caching (Anthropic 90% off cached tokens, OpenAI 50% off,
   DeepSeek auto)
2. cross-request hash caching (Cloudflare AI Gateway, etc.)
3. deterministic local resolution before the provider hop ("skip")

(1) is provider-side. (2) is gateway-side. Only (3) is novel, and only (3) is
worth building a startup around. We pre-registered a benchmark to measure (3)
specifically, on top of (1).

## What's locked

- Hypothesis: on Bucket A (agent / coding traffic), `clawpipe-full` (Booster +
  Cache + Router) saves ≥25% over `provider-cache` (provider with prompt
  caching), with quality regression rate <2%. Null: <10% saving or >2%
  regression. METHODOLOGY.md §Hypothesis (lock date 2026-05-04).
- Decision rule: ≥25% → commit to building the platform; 10–25% → ship the
  Booster as an open-source library only; <10% → do not push a standalone
  gateway. DECISION-RULE.md (lock date 2026-05-02, unchanged).
- Four baselines per the combined product plan §13: raw / provider-cache /
  gateway-cache / clawpipe-full.
- Three workload buckets, reported separately, no blended average: agent-coding
  / saas-chatbot-rag / structured-extraction.
- JSONL schema v1.0.0 (`bench/types.ts`), Wilson 95% CI on every proportion
  (`bench/stats.ts`, 15 tests in `bench/stats.test.ts`).

## What we measured so far (mock-mode placeholder)

The real-mode runner requires three provider keys; one (`GROQ_API_KEY`) is
not yet provisioned. Per the pre-registration we publish the mock-mode
result anyway with explicit disclosure.

Bucket A, all 3,478 prompts × 4 baselines = 13,912 rows, source
`results/mock/mock-bucket-a-full-2026-06-06.jsonl`:

```
raw             N=3478  skip=0.00%  cache=0.00%  cost=$8.40
provider-cache  N=3478  skip=0.00%  cache=30.02% [28.52%, 31.56%]  cost=$7.55
gateway-cache   N=3478  skip=0.00%  cache=54.95% [53.29%, 56.59%]  cost=$3.47
clawpipe-full   N=3478  skip=8.65% [7.76%, 9.64%]  cache=0.00%     cost=$8.05
```

The 8.65% skip is corpus-real (actual `Booster.tryResolve()` from the
local `clawpipe-ai` SDK against actual Bucket-A prompts). The cost numbers
are NOT — mock-mode `clawpipe-full` bypasses the real-mode provider-cache
fallback path (`baselines/clawpipe-full.ts:84-107`). The cost comparison
in mock is structurally invalid as a savings claim; we publish it for
schema-completeness only.

## What the skip rate suggests

Booster's structural strong suit is Bucket A (math, code, datetime, encoding,
JSON-shaped output) — see RULE-COVERAGE.md. The 8.65% [7.76%, 9.64%] skip
rate is below the 10% threshold for the library-first decision. The upper
confidence bound brushes 10%. Real-mode would test whether residual savings
from caching + routing push the total `clawpipe-full` vs `provider-cache`
delta above the threshold. The pre-registration binds us to whatever
real-mode says.

## Sample-size caveats

- Bucket A: 3,478 / 5,000 target = 70%. CIs are wider than ideal.
- Bucket B: 120 / 5,000 target = 2.4%. Preliminary only.
- Bucket C: 2,500 / 5,000 target = 50%. Reported, not gating.
- Synthetic share in Bucket A: 43%. Reported per-bucket per
  METHODOLOGY.md.

## Quality validation

- Bucket A: byte-equality for SWE-bench / SWE-Gym / synthetic; structural
  proxy ("exec-shape") for HumanEval / MBPP — not a full pass@1 (documented
  limitation in `bench/quality-eval.ts` header).
- Bucket B: judge-triple (GPT-5 + Claude Opus 4.7 + Gemini 2.5 Pro;
  blinded; ≥2 of 3 disagree = regression). Requires real-mode keys.
- Bucket C: byte-equality of normalized letter answers (MMLU).

## What we are explicitly not claiming

- Not claiming a real-mode result yet. Mock-mode rows carry `mock: true`.
- Not claiming the savings replicate at every provider price point.
- Not claiming generalisation beyond the published corpora.
- Not claiming production-equivalence.

## Reproduce + critique

```
git clone https://github.com/finsavvyai/clawpipe-booster-benchmark
cd clawpipe-booster-benchmark
npm install
npm run bench:mock      # key-free, <30s, produces results/mock/*.jsonl
npm run summarize       # rolls JSONL into markdown
```

Methodology, decision rule, raw JSONL, summary script — all under MIT.
Substantive methodology critiques are credited in the published benchmark
per METHODOLOGY.md §"Public review".
