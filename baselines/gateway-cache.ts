/** gateway-cache.ts — Baseline C (plan §13: gateway exact-request caching).
 *
 * Wraps baselines/cf-gateway.ts (Cloudflare AI Gateway with
 * cf-aig-cache-ttl=3600). Mock mode simulates a 25% cache-hit rate at the
 * gateway, separate from provider-cache's 30% prompt-cache rate, so the
 * summarized output has visible deltas across baselines.
 */

import type { BenchRow, CorpusRow, ExecutedBenchRow } from '../bench/types';
import { BASELINE_LETTERS, BENCH_ROW_SCHEMA_VERSION, withObservedOutput } from '../bench/types';
import { baselineC } from './cf-gateway';
import { computeCost } from './types';
import type { ModelChoice } from './types';
import { mockProviderResponse, mockCachedResponse } from './mock-fixtures';

export interface BaselineRunOpts {
  mock: boolean;
}

const MOCK_CACHE_RATE = 0.25;

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h;
}

export async function runGatewayCache(
  row: CorpusRow,
  model: ModelChoice,
  opts: BaselineRunOpts,
): Promise<ExecutedBenchRow> {
  const ts = new Date().toISOString();
  if (opts.mock) {
    // Different mod constant so cache-hit set differs from provider-cache.
    const isHit = ((djb2(row.id) >> 7) % 100) < MOCK_CACHE_RATE * 100;
    const r = isHit ? mockCachedResponse(row.prompt, model) : mockProviderResponse(row.prompt, model);
    return withObservedOutput({
      schema: BENCH_ROW_SCHEMA_VERSION,
      prompt_id: row.id,
      bucket: row.bucket,
      baseline: 'gateway-cache',
      baseline_letter: BASELINE_LETTERS['gateway-cache'],
      provider: model.provider,
      model: model.model,
      tokens_in: r.pIn,
      tokens_out: r.pOut,
      cost_usd: isHit ? 0 : computeCost(model.model, r.pIn, r.pOut, false),
      latency_ms: r.ms,
      cached: isHit,
      skipped: false,
      quality_pass: null,
      quality_method: 'none',
      timestamp: ts,
      source: row.source,
      mock: true,
    }, r.text);
  }
  const r = await baselineC.call(
    { id: row.id, prompt: row.prompt, bucket: row.bucket, source: row.source },
    model,
  );
  return withObservedOutput({
    schema: BENCH_ROW_SCHEMA_VERSION,
    prompt_id: row.id,
    bucket: row.bucket,
    baseline: 'gateway-cache',
    baseline_letter: BASELINE_LETTERS['gateway-cache'],
    provider: model.provider,
    model: model.model,
    tokens_in: r.prompt_tokens,
    tokens_out: r.completion_tokens,
    cost_usd: r.cost_usd,
    latency_ms: r.latency_ms,
    cached: r.cached,
    skipped: false,
    quality_pass: null,
    quality_method: 'none',
    timestamp: ts,
    source: row.source,
    mock: false,
    error: r.error,
  }, r.output);
}
