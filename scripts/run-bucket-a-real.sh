#!/usr/bin/env bash
# Bucket A compatibility entry point. All secret validation, spend enforcement,
# JSONL output, and decision reporting is owned by the canonical real runner.

set -euo pipefail
cd "$(dirname "$0")/.."

export BENCH_RUN_ID="${BENCH_RUN_ID:-real-bucket-a-$(date -u +%Y-%m-%dT%H%M%SZ)}"
export BENCH_SPEND_CAP_USD="${BENCH_SPEND_CAP_USD:-40}"
exec bash scripts/run-real.sh --bucket=a
