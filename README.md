# ClawPipe Booster — Public Benchmark

> **Status (2026-05-30)**: harness aligned to combined product plan
> §13/§27/§29. Mock-mode runs locally with no keys. Real-mode pending
> provider keys + spend approval. No real-mode numbers published yet.

This repo measures one specific claim from the combined ClawPipe
product plan: how often the deterministic Booster stage can skip an
LLM provider call entirely, **beyond what provider-side prompt caching
and a standard semantic-cache gateway already deliver**, on agent-coding,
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
- **Quality regression rate** per bucket using a per-bucket assertion
  method (byte-equality, JSON-shape, exec-shape proxy, or three-judge
  for natural language).

Every result row is self-describing JSONL conforming to `BenchRow` in
[`bench/types.ts`](bench/types.ts).

## The four baselines (plan §13)

| Plan name | Letter | Why it's a fair comparison |
|---|---|---|
| `raw` | A | Raw provider calls, no caching. Strawman, kept only for context. |
| `provider-cache` | B | Anthropic `cache_control` / OpenAI `prompt_cache_key` / DeepSeek auto / Gemini `systemInstruction`. The decision-relevant comparison. |
| `gateway-cache` | C | Cloudflare AI Gateway with `cf-aig-cache-ttl=3600`. On-platform comparison. |
| `clawpipe-full` | D | Booster + cache + router. Imports `Booster` from local `clawpipe-ai` (`file:../clawpipe/sdk`); uses all 29 default rule packs (246 rules). |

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
npm install
npm run bench:mock         # < 30s; deterministic fixtures; results/mock/*.jsonl
npx vitest run             # 45 tests
```

Mock-mode rows carry `mock: true`. They are NOT real measurements;
they exist so reviewers can run the full plan-§13 cross-product
locally without API keys.

## Real run (requires keys)

```bash
cp .env.example .env       # add OPENAI_API_KEY, ANTHROPIC_API_KEY, GROQ_API_KEY,
                           #     ANTHROPIC, GOOGLE_API_KEY, DEEPSEEK_API_KEY,
                           #     HF_TOKEN (LMSYS), CF_ACCOUNT_ID/CF_AI_GATEWAY_ID,
                           #     CLAWPIPE_API_KEY/CLAWPIPE_PROJECT_ID
npm run pull:corpora       # top up corpora
npm run bench:real         # full 4-baseline × 3-bucket × 3-day run
npm run summarize          # fold into results/summary.md with Wilson 95% CIs
```

`scripts/run-real.sh` aborts with an explicit error message if any
required key is missing. Approximate full reproduction cost: **~$80**
(eight models across four providers, three independent runs per
bucket). Spend is capped at `BENCH_SPEND_CAP_USD` (default `80`); the
runner hard-kills at 25% over cap.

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
`1.0.0`. Every row carries `prompt_id`, `bucket`, `baseline`,
`baseline_letter`, `provider`, `model`, `tokens_in`, `tokens_out`,
`cost_usd`, `latency_ms`, `cached`, `skipped`, `quality_pass`,
`quality_method`, `timestamp`, `source`, optional `mock`,
`booster_rule`, and `error`. Full schema table is in METHODOLOGY.md
("Result JSONL schema").

## Quality validation

Per-bucket assertion methods are documented in METHODOLOGY.md and
implemented in [`bench/quality-eval.ts`](bench/quality-eval.ts):

- Bucket A: byte-equality on the reference output, or exec-shape proxy
  for HumanEval/MBPP code prompts (full pass@1 requires a sandbox and
  is out of scope; the limitation is in code comments).
- Bucket B: judge-triple (GPT-5 / Claude Opus 4.7 / Gemini 2.5 Pro;
  ≥2 of 3 disagree = regression). Implementation in
  [`bench/quality.ts`](bench/quality.ts).
- Bucket C: byte-equality on the A/B/C/D letter answer.

## License

[MIT](LICENSE). Corpora retain their original licenses (see
[corpora/PROVENANCE.md](corpora/PROVENANCE.md) and the per-file
`license` field in `corpora/manifest.json`).
