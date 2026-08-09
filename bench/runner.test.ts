/** runner.test.ts — golden-snapshot end-to-end test for a synthetic bucket.
 *
 * Runs the full mock dispatch across 5 synthetic prompts × 4 baselines and
 * asserts the row schema + invariants. This is the closest thing to a
 * "smoke test for the smoke runner" — if this fails, `npm run bench:mock`
 * is broken.
 */

import { describe, it, expect } from 'vitest';
import { runBaseline, MODELS } from '../baselines/index';
import { evalQuality } from './quality-eval';
import { BENCH_ROW_SCHEMA_VERSION, OBSERVED_OUTPUT } from './types';
import type { BaselineKey, CorpusRow } from './types';
import { missingRealModeKeys, requiredRealModeKeys } from './runner';

const ALL_BASELINES: BaselineKey[] = ['raw', 'provider-cache', 'gateway-cache', 'clawpipe-full'];

const SYNTHETIC_BUCKET: CorpusRow[] = [
  { id: 'syn-001', bucket: 'a', source: 'synthetic-test', prompt: 'What is 2 + 2?', reference: '4', quality_method: 'byte-equal' },
  { id: 'syn-002', bucket: 'a', source: 'synthetic-test', prompt: 'Write a function add(a,b)', reference: 'def add(a,b): return a+b', quality_method: 'byte-equal' },
  { id: 'syn-003', bucket: 'a', source: 'synthetic-test', prompt: 'Decode this base64: SGVsbG8=', reference: 'Hello', quality_method: 'byte-equal' },
  { id: 'syn-004', bucket: 'a', source: 'synthetic-test', prompt: 'Tell me about Renaissance art.', quality_method: 'byte-equal' },
  { id: 'syn-005', bucket: 'a', source: 'synthetic-test', prompt: 'Convert 42 to hexadecimal.', reference: '0x2A', quality_method: 'byte-equal' },
];

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h;
}

describe('runner end-to-end (mock)', () => {
  it('emits exactly bucket-size × baselines rows', async () => {
    const rows = [];
    for (const r of SYNTHETIC_BUCKET) {
      for (const b of ALL_BASELINES) {
        const m = MODELS[djb2(r.id) % MODELS.length];
        const out = await runBaseline(b, r, m, { mock: true });
        out.quality_pass = evalQuality(r, out.skipped ? '[booster-local]' : '[fixture]').pass;
        rows.push(out);
      }
    }
    expect(rows.length).toBe(SYNTHETIC_BUCKET.length * ALL_BASELINES.length);
  });

  it('every row has mock:true in mock mode', async () => {
    const r = await runBaseline('raw', SYNTHETIC_BUCKET[0], MODELS[0], { mock: true });
    expect(r.mock).toBe(true);
  });

  it('every row carries schema version + non-empty timestamp', async () => {
    const r = await runBaseline('raw', SYNTHETIC_BUCKET[0], MODELS[0], { mock: true });
    expect(r.schema).toBe(BENCH_ROW_SCHEMA_VERSION);
    expect(r.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('clawpipe-full cost <= raw cost for the same prompt (mock invariant)', async () => {
    for (const row of SYNTHETIC_BUCKET) {
      const m = MODELS[djb2(row.id) % MODELS.length];
      const rawR = await runBaseline('raw', row, m, { mock: true });
      const fullR = await runBaseline('clawpipe-full', row, m, { mock: true });
      expect(fullR.cost_usd).toBeLessThanOrEqual(rawR.cost_usd);
    }
  });

  it('retains output in memory but never serializes it', async () => {
    const result = await runBaseline('raw', SYNTHETIC_BUCKET[0], MODELS[0], { mock: true });
    expect(result[OBSERVED_OUTPUT]).not.toBe('');
    expect(JSON.stringify(result)).not.toContain('observed-output');
    expect(JSON.stringify(result)).not.toContain(result[OBSERVED_OUTPUT]);
  });
});

describe('real-mode preflight', () => {
  it('requires every provider actually used plus Cloudflare for baseline C', () => {
    const keys = requiredRealModeKeys(ALL_BASELINES);
    expect(keys).toEqual([
      'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GOOGLE_API_KEY',
      'DEEPSEEK_API_KEY', 'CF_ACCOUNT_ID', 'CF_AI_GATEWAY_ID',
    ]);
    expect(keys).not.toContain('GROQ_API_KEY');
  });

  it('reports only absent values', () => {
    expect(missingRealModeKeys(['raw'], { OPENAI_API_KEY: 'x' })).toEqual([
      'ANTHROPIC_API_KEY', 'GOOGLE_API_KEY', 'DEEPSEEK_API_KEY',
    ]);
  });
});
