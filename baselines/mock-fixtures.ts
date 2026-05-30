/** mock-fixtures.ts — deterministic provider responses for `bench:mock`.
 *
 * IMPORTANT: every row produced via these fixtures has `mock: true` in the
 * BenchRow output. Mock-mode rows MUST NOT be reported as real measurements.
 *
 * Token counts: prompt_tokens = ceil(prompt.length / 4), completion_tokens
 * is a per-bucket fixed budget. This is a deliberate fiction designed to
 * let `bench:mock` complete in < 30s and produce a JSONL that exercises
 * every downstream aggregator. The numbers are NOT representative of real
 * provider behaviour and must not be cited as such.
 */

import type { ModelChoice } from './types';

export interface MockResponse {
  text: string;
  pIn: number;
  pOut: number;
  ms: number;
}

const COMPLETION_BUDGET = 64;

/** Deterministic mock provider response. Same prompt + model = same output. */
export function mockProviderResponse(prompt: string, model: ModelChoice): MockResponse {
  const pIn = Math.max(1, Math.ceil(prompt.length / 4));
  const pOut = COMPLETION_BUDGET;
  const hash = djb2(prompt + ':' + model.provider + ':' + model.model);
  // Deterministic synthetic latency in 30–230 ms range.
  const ms = 30 + (hash % 200);
  // Marker so reviewers grep'ing real outputs catch any leak of mock data.
  const text = `[MOCK ${model.provider}/${model.model}] response_hash=${hash}`;
  return { text, pIn, pOut, ms };
}

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  }
  return h;
}

/** Deterministic mock cache-hit response — used by the provider-cache and
 *  gateway-cache baselines in mock mode to simulate a cache hit rate. */
export function mockCachedResponse(prompt: string, model: ModelChoice): MockResponse {
  const r = mockProviderResponse(prompt, model);
  return { ...r, text: `[MOCK-CACHED] ${r.text}`, ms: Math.max(5, Math.floor(r.ms / 3)) };
}
