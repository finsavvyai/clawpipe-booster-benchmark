#!/usr/bin/env bash
# run-mock.sh — key-free smoke run of the full plan-§13 cross-product.
#
# Completes in < 30s. Output is `mock: true` on every row; never publishable
# as real measurement. Used by CI + reviewer smoke checks.
#
# Per acceptance-checklist item #9: deterministic fixtures, clearly marked,
# not pretending to be real measurements.

set -euo pipefail
cd "$(dirname "$0")/.."

LIMIT="${BENCH_MOCK_LIMIT:-25}"
echo "bench:mock — limit=${LIMIT} prompts/bucket"
echo "bench:mock — buckets=a,b,c baselines=raw,provider-cache,gateway-cache,clawpipe-full"
echo

t0=$(date +%s)
RUN_ID="${BENCH_RUN_ID:-mock-$(date -u +%Y-%m-%d)}"
npx tsx bench/runner.ts --mock --limit="${LIMIT}" --run="${RUN_ID}"
npx tsx bench/summarize.ts --mode=mock --run="${RUN_ID}"
t1=$(date +%s)
elapsed=$((t1 - t0))
echo
echo "bench:mock — completed in ${elapsed}s"

if [ "${elapsed}" -gt 30 ]; then
  echo "WARN: bench:mock exceeded 30s budget (${elapsed}s)" >&2
fi
