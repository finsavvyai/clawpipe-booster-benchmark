#!/usr/bin/env bash
# run-real.sh — real-mode benchmark run.
#
# Requires OPENAI_API_KEY, ANTHROPIC_API_KEY, GROQ_API_KEY in the
# environment (load via `set -a; source .env; set +a` or your secret
# manager). The runner aborts with a clear error if any required key is
# missing — see assertRealModeKeys in bench/runner.ts.
#
# Spend cap: BENCH_SPEND_CAP_USD (default 80) — runner honors this via
# the per-row cost rollup in bench/run.ts.
#
# This script does NOT run in CI. It costs real money. Use it manually.

set -euo pipefail
cd "$(dirname "$0")/.."

missing=()
for k in OPENAI_API_KEY ANTHROPIC_API_KEY GROQ_API_KEY; do
  if [ -z "${!k:-}" ]; then
    missing+=("$k")
  fi
done
if [ "${#missing[@]}" -gt 0 ]; then
  echo "bench:real — missing required env vars:" >&2
  for k in "${missing[@]}"; do echo "  $k" >&2; done
  echo "" >&2
  echo "Set them in .env (see .env.example) and re-run." >&2
  exit 2
fi

echo "bench:real — starting full run"
echo "bench:real — spend cap: \$${BENCH_SPEND_CAP_USD:-80}"
echo

npx tsx bench/runner.ts
echo
echo "bench:real — done. Use 'npm run summarize' to fold into markdown."
