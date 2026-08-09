# ClawPipe Booster — Public Benchmark

> **Status (2026-08-09):** no-spend decision rehearsal, tests, dated pricing,
> public-package install, and PushCI definition are ready. No real provider run
> or publishable savings result exists. A paid run still requires
> operator-approved secrets, spend, current corpora, and the SDK
> rule-attribution release.

This repo measures one specific claim from the combined ClawPipe
product plan: how often the deterministic Booster stage can skip an
LLM provider call entirely, **beyond what provider-side prompt caching
and an exact-request gateway cache already deliver**, on agent-coding,
SaaS-chatbot/RAG, and structured-extraction workloads.

If the answer is "not much," this repo will say so. The methodology
([`METHODOLOGY.md`](METHODOLOGY.md)) and decision rule
([`DECISION-RULE.md`](DECISION-RULE.md)) are locked **before** the
real-mode runs to prevent post-hoc selection.

## What the benchmark measures

- **Skip rate** per bucket (proportion of prompts the Booster resolves
  locally without an LLM call), reported with a Wilson 95% CI.
- **Cost delta** between `clawpipe-full` and each of the three
  comparison baselines, per bucket. The decision-relevant number is
  `clawpipe-full` vs `provider-cache` on Bucket A.
- **Latency** p50 / p95 per bucket × baseline.
- **Quality regression rate** among Booster skips: normalized equality for
  Buckets A/C and a blinded three-judge comparison for Bucket B.

Every result row is self-describing JSONL conforming to `BenchRow` in
[`bench/types.ts`](bench/types.ts).

## The four baselines (plan §13)

| Plan name | Letter | Why it's a fair comparison |
|---|---|---|
| `raw` | A | Raw provider calls, no caching. Strawman, kept only for context. |
| `provider-cache` | B | Anthropic `cache_control` / OpenAI `prompt_cache_key` / DeepSeek auto / Gemini `systemInstruction`. The decision-relevant comparison. |
| `gateway-cache` | C | Cloudflare AI Gateway with `cf-aig-cache-ttl=3600`. On-platform comparison. |
| `clawpipe-full` | D | Booster plus provider-cache fallback. Uses the public, pinned `clawpipe-ai` package so a standalone clone is reproducible. |

On a Booster miss, D reuses the already-observed paired B measurement. It does
not issue the request again, so baseline ordering cannot warm a provider cache
or introduce a different model sample into the treatment.

The reportable number is the delta between `clawpipe-full` and
`provider-cache`, and between `clawpipe-full` and `gateway-cache`. See
[`DECISION-RULE.md`](DECISION-RULE.md) for the binding thresholds
(≥25% commit / 10–25% library-first / <10% do-not-push).

## The three workload buckets (plan §13)

| Bucket | Label | Why |
|---|---|---|
| A | agent-coding | Booster's best-fit traffic (math, code, JSON, datetime, encoding, regex). Decision-rule gated on this bucket. |
| B | saas-chatbot-rag | Natural language, summarization, open-ended Q&A. Booster's worst case per RULE-COVERAGE.md. |
| C | structured-extraction | Multiple-choice and structured outputs. Tests rule library coverage. |

Per-bucket inventory is the source of truth at
[`corpora/manifest.json`](corpora/manifest.json). Today's totals:
A=3,478 / B=120 / C=2,500 (targets: 5,000 each — see STATUS.md for
which sources are blocked).

We publish all three numbers separately. **No blended average.**

## Quick start (mock mode, no keys)

```bash
git clone https://github.com/finsavvyai/clawpipe-booster-benchmark.git
cd clawpipe-booster-benchmark
npm ci
npm run bench:mock         # < 30s; deterministic fixtures; results/mock/*.jsonl
npm test                   # harness, report, quality, stats, and baseline tests
npm run preflight          # dependency + pricing + attribution readiness
```

Mock-mode rows carry `mock: true`. They are NOT real measurements;
they exist so reviewers can run the full plan-§13 cross-product
locally without API keys.

Before publishing a new SDK, the exact packed candidate can be exercised in an
isolated copy of this benchmark without changing the public dependency pin:

```bash
bash scripts/verify-sdk-candidate.sh /absolute/path/clawpipe-ai-3.8.0.tgz
```

This validates the installed version and rule-attribution API, then runs the
benchmark tests, TypeScript check, and static preflight. It does not call a
provider or publish the package.

## Real run (requires keys)

Materialize `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY`,
`DEEPSEEK_API_KEY`, `CF_ACCOUNT_ID`, and `CF_AI_GATEWAY_ID` into the process
from the approved secret manager. Do not create a repository environment file.

```bash
npm run pull:corpora
BENCH_SPEND_CAP_USD=80 npm run bench:real
```

`scripts/run-real.sh` aborts before calls when required values are missing,
bounds every response to 1,024 output tokens, stops before the next request
once `BENCH_SPEND_CAP_USD` is reached, and automatically creates a decision
report. Any provider error, incomplete pair, unattributed Booster skip, or
unscored skipped response makes that report non-decision-ready. A real report
also needs at least 1,000 Bucket A prompts; smaller paid canaries test plumbing
but cannot bind the investment decision.

## Reproducing against your own traffic

The runner's input is any JSONL conforming to `CorpusRow` in
`bench/types.ts`. To benchmark against your own traffic:

1. Drop your prompts into `corpora/<bucket>/<your-source>.jsonl` (one
   JSON object per line with `id`, `prompt`, optional `reference` and
   `quality_method`).
2. Add the file to `corpora/manifest.json` under the matching bucket.
3. Re-run `npm run bench:real`. The harness emits one row per
   (prompt, baseline) pair so per-customer aggregates can be computed
   downstream.

The methodology is workload-agnostic by design: only the corpus
changes, the baselines and decision rule do not.

## Output schema

Every JSONL row written by `bench/runner.ts` conforms to the `BenchRow`
interface in [`bench/types.ts`](bench/types.ts), schema version
`1.1.0`. Every row carries `prompt_id`, `bucket`, `baseline`,
`baseline_letter`, `provider`, `model`, `tokens_in`, `tokens_out`,
`cost_usd`, `latency_ms`, `cached`, `skipped`, `quality_pass`,
`quality_method`, `timestamp`, `source`, optional blinded judge votes,
`mock`, `booster_rule`, and `error`. Provider and local response text is used
only in memory for paired quality scoring and is not serialized. Full schema table is in METHODOLOGY.md
("Result JSONL schema").

## Quality validation

Only Booster-skipped outputs need treatment-quality evidence:

- Bucket A/C skips use normalized equality against the paired
  `provider-cache` response for the same prompt.
- Bucket B skips use blinded judge-triple (GPT-5 / Claude Opus 4.7 /
  Gemini 2.5 Pro; at least two disagreements means regression).
- Non-skipped `clawpipe-full` rows use the same provider-cache fallback and do
  not manufacture a separate quality claim.

## License

[MIT](LICENSE). Corpora retain their original licenses (see
[corpora/PROVENANCE.md](corpora/PROVENANCE.md) and the per-file
`license` field in `corpora/manifest.json`).
