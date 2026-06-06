# Bucket-A Benchmark Summary — mock-bucket-a-full-2026-06-06.jsonl

**Mode:** MOCK (deterministic fixtures, every row carries `mock: true`)
**Bucket:** A
**Prompts per baseline:** 3478
**Source:** `/Users/shaharsolomon/dev/projects/portfolio/clawpipe-booster-benchmark/results/mock/mock-bucket-a-full-2026-06-06.jsonl`

## Per-baseline aggregates

| Baseline | N | Total cost | Cost / 1K | Skip rate (Wilson 95%) | Cache rate (Wilson 95%) | p50 ms | p95 ms |
|---|---|---|---|---|---|---|---|
| raw | 3478 | $8.3990 | $2.4149 | 0.00% [0.00%, 0.11%] | 0.00% [0.00%, 0.11%] | 131 | 220 |
| provider-cache | 3478 | $7.5473 | $2.1700 | 0.00% [0.00%, 0.11%] | 30.02% [28.52%, 31.56%] | 87 | 217 |
| gateway-cache | 3478 | $3.4672 | $0.9969 | 0.00% [0.00%, 0.11%] | 54.95% [53.29%, 56.59%] | 62 | 208 |
| clawpipe-full | 3478 | $8.0515 | $2.3150 | 8.65% [7.76%, 9.64%] | 0.00% [0.00%, 0.11%] | 0 | 0 |

## Decision-rule input (clawpipe-full vs provider-cache)

- Incremental cost saving: **-6.68%**
  - clawpipe-full total cost: $8.0515
  - provider-cache total cost: $7.5473
- Paired "clawpipe-full cheaper" rate (Wilson 95%): 11.10% [10.10%, 12.19%]
- Mean per-prompt absolute savings (normal-approx 95%): $-0.0001 [$-0.0002, $-0.0001]
- Decision per DECISION-RULE.md: **DO-NOT-PUSH (<10%, plan §13)**

## Quality regression

- clawpipe-full quality pass rate (Wilson 95%): 0.00% [0.00%, 0.00%] on 0 scored rows

## Notes

- This is a MOCK-mode run. Every row carries `mock: true`. The cost numbers are derived from `mockProviderResponse` token estimates (`baselines/mock-fixtures.ts`) and are NOT representative of real provider billing. The skip rate IS the Booster's deterministic behaviour on the actual Bucket-A corpus.
- Real-mode rerun is gated on GROQ_API_KEY (not present in operator's vault as of 2026-06-06). The harness aborts at `bench/runner.ts:74` until that key is supplied.
