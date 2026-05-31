/** raw-baseline.ts — Baseline A (plan §13: raw provider calls, no caching).
 *
 * Wraps the existing baselines/raw.ts (which speaks real provider HTTP) and
 * emits BenchRow shape. In mock mode it returns a deterministic fixture
 * with `mock: true` set. Never produces a row labelled real unless an
 * actual provider response came back.
 */

import type { BenchRow, CorpusRow } from '../bench/types';
import { BASELINE_LETTERS } from '../bench/types';
import { baselineA } from './raw';
import { computeCost } from './types';
import type { ModelChoice } from './types';
import { mockProviderResponse } from './mock-fixtures';

export interface BaselineRunOpts {
  mock: boolean;
}

export async function runRaw(
  row: CorpusRow,
  model: ModelChoice,
  opts: BaselineRunOpts,
): Promise<BenchRow> {
  const ts = new Date().toISOString();
  if (opts.mock) {
    const r = mockProviderResponse(row.prompt, model);
    return {
      schema: '1.0.0',
      prompt_id: row.id,
      bucket: row.bucket,
      baseline: 'raw',
      baseline_letter: BASELINE_LETTERS.raw,
      provider: model.provider,
      model: model.model,
      tokens_in: r.pIn,
      tokens_out: r.pOut,
      cost_usd: computeCost(model.model, r.pIn, r.pOut, false),
      latency_ms: r.ms,
      cached: false,
      skipped: false,
      quality_pass: null,
      quality_method: 'none',
      timestamp: ts,
      source: row.source,
      mock: true,
    };
  }
  const r = await baselineA.call(
    { id: row.id, prompt: row.prompt, bucket: row.bucket, source: row.source },
    model,
  );
  return {
    schema: '1.0.0',
    prompt_id: row.id,
    bucket: row.bucket,
    baseline: 'raw',
    baseline_letter: BASELINE_LETTERS.raw,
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
  };
}
