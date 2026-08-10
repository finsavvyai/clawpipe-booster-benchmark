import { describe, expect, it } from 'vitest';
import { buildDecisionReport } from './report';
import { BENCH_ROW_SCHEMA_VERSION } from './types';
import type { BaselineKey, BenchRow, BucketKey } from './types';

const baselines: BaselineKey[] = ['raw', 'provider-cache', 'gateway-cache', 'clawpipe-full'];
const letters: Record<BaselineKey, BenchRow['baseline_letter']> = {
  raw: 'A', 'provider-cache': 'B', 'gateway-cache': 'C', 'clawpipe-full': 'D',
};

function fixtureRows(bucketAPrompts = 1000): BenchRow[] {
  const rows: BenchRow[] = [];
  for (const bucket of ['a', 'b', 'c'] as BucketKey[]) {
    const count = bucket === 'a' ? bucketAPrompts : 2;
    for (let index = 0; index < count; index++) {
      const promptId = `${bucket}-${index + 1}`;
      for (const baseline of baselines) {
        const skipped = baseline === 'clawpipe-full' && index % 2 === 0;
        rows.push({
          schema: BENCH_ROW_SCHEMA_VERSION, prompt_id: promptId, bucket, baseline,
          baseline_letter: letters[baseline], provider: skipped ? 'booster-local' : 'openai',
          model: skipped ? 'booster' : 'gpt-5', tokens_in: skipped ? 0 : 10,
          tokens_out: skipped ? 0 : 5, cost_usd: skipped ? 0 : 1,
          latency_ms: 10, cached: false, skipped,
          quality_pass: skipped ? true : null,
          quality_method: skipped ? 'byte-equal' : 'none',
          timestamp: '2026-08-09T00:00:00.000Z', source: 'public-corpus', mock: false,
          booster_rule: skipped ? 'math-basic' : undefined,
        });
      }
    }
  }
  return rows;
}

describe('decision report', () => {
  it('binds a complete real run to the pre-registered threshold', () => {
    const report = buildDecisionReport(fixtureRows(), 'real', 'real-1');
    expect(report.decisionReady).toBe(true);
    expect(report.bucketADeltaPct).toBe(50);
    expect(report.decision).toBe('commit');
  });

  it('never treats mock evidence as decision-ready', () => {
    const report = buildDecisionReport(fixtureRows(), 'mock', 'mock-1');
    expect(report.decisionReady).toBe(false);
    expect(report.blockers).toContain('mock-mode evidence cannot drive the product decision');
  });

  it('keeps a small real canary from binding the decision', () => {
    const report = buildDecisionReport(fixtureRows(10), 'real', 'real-canary');
    expect(report.decisionReady).toBe(false);
    expect(report.blockers).toContain('bucket a: fewer than 1000 prompts cannot bind the decision');
  });

  it('blocks provider errors and missing quality evidence', () => {
    const rows = fixtureRows();
    rows[0].error = 'provider failed';
    const skipped = rows.find((row) => row.skipped)!;
    skipped.quality_pass = null;
    const report = buildDecisionReport(rows, 'real', 'real-bad');
    expect(report.decisionReady).toBe(false);
    expect(report.blockers.some((value) => value.includes('provider error'))).toBe(true);
    expect(report.blockers.some((value) => value.includes('lack quality evidence'))).toBe(true);
  });

  it('blocks treatment fallbacks that differ from the paired control', () => {
    const rows = fixtureRows();
    const fallback = rows.find((row) => row.baseline === 'clawpipe-full' && !row.skipped)!;
    fallback.cost_usd = 0.5;
    const report = buildDecisionReport(rows, 'real', 'real-contaminated');
    expect(report.decisionReady).toBe(false);
    expect(report.blockers.some((value) => value.includes('differ from paired provider-cache control'))).toBe(true);
  });
});
