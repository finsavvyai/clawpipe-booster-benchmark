#!/usr/bin/env bash
# run-bucket-a-real.sh — real-mode benchmark, Bucket A (agent/coding) only.
#
# Why bucket-A-only:
#   Bucket A is the strongest-fit workload per combined-plan §10 (engineering
#   teams using AI coding agents). The plan §13 decision rule turns on Bucket A
#   specifically: ≥25% incremental savings on Bucket A → commit to platform.
#   Running A alone produces the first publishable evidence in ~3h at ~$30.
#
# Buckets B (chatbot+RAG) and C (structured-extraction) are out of scope here.
#   B is currently 120 prompts (preliminary, LMSYS pull pending).
#   C is ready (2500 prompts) but does not move the §13 decision.
#   Run them later via scripts/run-real.sh (full) or --bucket=c.
#
# Requires:
#   OPENAI_API_KEY, ANTHROPIC_API_KEY, GROQ_API_KEY in env.
#   Load via: set -a; source .env; set +a
#
# Spend cap:
#   BENCH_SPEND_CAP_USD (default 40) — runner honors this via the per-row
#   cost rollup in bench/runner.ts. The 40 USD default assumes:
#     3,478 prompts × 4 baselines = 13,912 calls
#     mean cost per call ≈ $0.002 (mix of GPT-4o-mini / Claude Haiku / Groq llama-3.1-8b)
#     adjusted by per-baseline LLM-touch rate (Booster ~30% skip, cache ~35% hit)
#   ≈ $20–30 expected, $40 cap with 30–50% safety margin
#
# Wall time:
#   Estimated 2.5–3.5 hours for 13,912 calls at ~3 req/sec aggregate (parallel
#   per baseline, single-threaded within). Run during a meeting or overnight.

set -euo pipefail
cd "$(dirname "$0")/.."

# ---- env check ------------------------------------------------------------
missing=()
for k in OPENAI_API_KEY ANTHROPIC_API_KEY GROQ_API_KEY; do
  if [ -z "${!k:-}" ]; then
    missing+=("$k")
  fi
done
if [ "${#missing[@]}" -gt 0 ]; then
  echo "run-bucket-a-real — missing required env vars:" >&2
  for k in "${missing[@]}"; do echo "  $k" >&2; done
  echo "" >&2
  echo "Set them in .env (see .env.example) and re-run." >&2
  echo "" >&2
  echo "Quick test first (no keys needed):" >&2
  echo "  npm run bench:mock -- --bucket=a" >&2
  exit 2
fi

# ---- budget guard ---------------------------------------------------------
CAP="${BENCH_SPEND_CAP_USD:-40}"
echo "run-bucket-a-real — config:"
echo "  bucket:       a (agent/coding, 3,478 prompts)"
echo "  baselines:    raw, provider-cache, gateway-cache, clawpipe-full"
echo "  spend cap:    \$${CAP} (set BENCH_SPEND_CAP_USD to override)"
echo "  est. wall:    ~3 hours"
echo "  output:       results/real/real-bucket-a-$(date -u +%Y-%m-%d).jsonl"
echo ""
echo "This will charge the API keys in your environment."
read -r -p "Type 'run' to start, anything else to abort: " confirm
if [ "$confirm" != "run" ]; then
  echo "aborted."
  exit 1
fi

# ---- run ------------------------------------------------------------------
RUN_ID="real-bucket-a-$(date -u +%Y-%m-%d)"
export BENCH_SPEND_CAP_USD="$CAP"
echo ""
echo "run-bucket-a-real — starting"
echo ""
time npx tsx bench/runner.ts --bucket=a --run="$RUN_ID"

echo ""
echo "run-bucket-a-real — complete"
echo "  results:   results/real/${RUN_ID}.jsonl"
echo "  summary:   results/real/${RUN_ID}-summary.json"
echo ""
echo "Next: npm run summarize -- --run=${RUN_ID}"
echo "      then publish per METHODOLOGY.md §Reporting."
