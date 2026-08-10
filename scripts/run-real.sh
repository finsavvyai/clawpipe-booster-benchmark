#!/usr/bin/env bash
# run-real.sh — real-mode benchmark run.
#
# Requires provider keys plus the Cloudflare AI Gateway identifiers in the
# process environment, materialized by the operator's secret manager. The
# runner never reads repository environment files.
#
# Spend cap: BENCH_SPEND_CAP_USD (default 80) — runner honors this via
# the per-row cost rollup in bench/runner.ts.
#
# This script does NOT run in CI. It costs real money. Use it manually.

set -euo pipefail
cd "$(dirname "$0")/.."

missing=()
for k in OPENAI_API_KEY ANTHROPIC_API_KEY GOOGLE_API_KEY DEEPSEEK_API_KEY CF_ACCOUNT_ID CF_AI_GATEWAY_ID; do
  if [ -z "${!k:-}" ]; then
    missing+=("$k")
  fi
done
if [ "${#missing[@]}" -gt 0 ]; then
  echo "bench:real — missing required env vars:" >&2
  for k in "${missing[@]}"; do echo "  $k" >&2; done
  echo "" >&2
  echo "Materialize them from the approved secret manager and re-run." >&2
  exit 2
fi

echo "bench:real — starting full run"
echo "bench:real — spend cap: \$${BENCH_SPEND_CAP_USD:-80}"
echo

RUN_ID="${BENCH_RUN_ID:-real-$(date -u +%Y-%m-%dT%H%M%SZ)}"
npx tsx bench/runner.ts --run="${RUN_ID}" "$@"
echo
echo "bench:real — validating decision report"
npx tsx bench/summarize.ts --mode=real --run="${RUN_ID}"
echo "bench:real — done"
