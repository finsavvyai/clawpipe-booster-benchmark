/** provider-cache.ts — Baseline B (plan §13: provider with prompt caching).
 *
 * Wraps baselines/cached.ts (Anthropic cache_control / OpenAI
 * prompt_cache_key / DeepSeek auto-cache / Gemini systemInstruction). Mock
 * mode simulates a deterministic 30% cache-hit rate so summarize can render
 * cache-rate columns end-to-end without API keys.
 */

import type { BenchRow, CorpusRow, ExecutedBenchRow } from '../bench/types';
import { BASELINE_LETTERS, BENCH_ROW_SCHEMA_VERSION, withObservedOutput } from '../bench/types';
import { baselineB } from './cached';
import { computeCost } from './types';
import type { ModelChoice } from './types';
import { mockProviderResponse, mockCachedResponse } from './mock-fixtures';

export interface BaselineRunOpts {
  mock: boolean;
}

const MOCK_CACHE_RATE = 0.30;

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h;
}

export async function runProviderCache(
  row: CorpusRow,
  model: ModelChoice,
  opts: BaselineRunOpts,
): Promise<ExecutedBenchRow> {
  const ts = new Date().toISOString();
  if (opts.mock) {
    const isHit = (djb2(row.id) % 100) < MOCK_CACHE_RATE * 100;
    const r = isHit ? mockCachedResponse(row.prompt, model) : mockProviderResponse(row.prompt, model);
    const cachedIn = isHit ? r.pIn : 0;
    const uncachedIn = r.pIn - cachedIn;
    return withObservedOutput({
      schema: BENCH_ROW_SCHEMA_VERSION,
      prompt_id: row.id,
      bucket: row.bucket,
      baseline: 'provider-cache',
      baseline_letter: BASELINE_LETTERS['provider-cache'],
      provider: model.provider,
      model: model.model,
      tokens_in: r.pIn,
      tokens_out: r.pOut,
      cost_usd:
        computeCost(model.model, uncachedIn, r.pOut, false) +
        (cachedIn > 0 ? computeCost(model.model, cachedIn, 0, true) : 0),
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
  const r = await baselineB.call(
    { id: row.id, prompt: row.prompt, bucket: row.bucket, source: row.source },
    model,
  );
  return withObservedOutput({
    schema: BENCH_ROW_SCHEMA_VERSION,
    prompt_id: row.id,
    bucket: row.bucket,
    baseline: 'provider-cache',
    baseline_letter: BASELINE_LETTERS['provider-cache'],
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
