import { pairedSavingsCI, meanSavingsCI, percentile, wilson95 } from './stats';
import { BENCH_ROW_SCHEMA_VERSION } from './types';
import type { BaselineKey, BenchRow, BucketKey } from './types';

const BASELINES: BaselineKey[] = ['raw', 'provider-cache', 'gateway-cache', 'clawpipe-full'];
const BUCKETS: BucketKey[] = ['a', 'b', 'c'];
export const DECISION_MIN_BUCKET_A_PROMPTS = 1000;

export interface BucketReport {
  bucket: BucketKey;
  prompts: number;
  rowsByBaseline: Record<BaselineKey, number>;
  errorRows: number;
  providerCacheCostUsd: number;
  clawpipeCostUsd: number;
  incrementalSavingsPct: number | null;
  cheaperPairRate95: ReturnType<typeof pairedSavingsCI>;
  meanSavingsUsd95: ReturnType<typeof meanSavingsCI>;
  skipRate95: ReturnType<typeof wilson95>;
  qualityRegressionRate: number | null;
  latencyP50Ms: number;
  latencyP95Ms: number;
  syntheticShare: number;
}

export interface DecisionReport {
  runId: string;
  mode: 'mock' | 'real';
  rowCount: number;
  decisionReady: boolean;
  blockers: string[];
  warnings: string[];
  buckets: BucketReport[];
  bucketADeltaPct: number | null;
  decision: 'commit' | 'library-first' | 'do-not-push' | 'not-ready';
}

function round(value: number): number { return Math.round(value * 1e6) / 1e6; }

function deltaPct(treatment: number, control: number): number | null {
  return control > 0 ? round(((control - treatment) / control) * 100) : null;
}

function rowsFor(rows: BenchRow[], bucket: BucketKey, baseline: BaselineKey): BenchRow[] {
  return rows.filter((row) => row.bucket === bucket && row.baseline === baseline);
}

function bucketReport(
  rows: BenchRow[], bucket: BucketKey, mode: 'mock' | 'real', blockers: string[],
): BucketReport {
  const grouped = Object.fromEntries(BASELINES.map((baseline) => [baseline, rowsFor(rows, bucket, baseline)])) as Record<BaselineKey, BenchRow[]>;
  const promptIds = new Set(Object.values(grouped).flat().map((row) => row.prompt_id));
  for (const baseline of BASELINES) {
    if (grouped[baseline].length !== promptIds.size) {
      blockers.push(`bucket ${bucket}: ${baseline} has ${grouped[baseline].length}/${promptIds.size} rows`);
    }
  }
  const control = new Map(grouped['provider-cache'].map((row) => [row.prompt_id, row]));
  const treatment = new Map(grouped['clawpipe-full'].map((row) => [row.prompt_id, row]));
  const pairs = [...promptIds].flatMap((id) => {
    const b = control.get(id), d = treatment.get(id);
    return b && d ? [{ control: b.cost_usd, treatment: d.cost_usd }] : [];
  });
  if (pairs.length !== promptIds.size) blockers.push(`bucket ${bucket}: incomplete provider-cache/clawpipe pairs`);
  const dRows = grouped['clawpipe-full'];
  const fallbackMismatches = dRows.filter((row) => {
    if (row.skipped) return false;
    const paired = control.get(row.prompt_id);
    return !paired || row.provider !== paired.provider || row.model !== paired.model ||
      row.tokens_in !== paired.tokens_in || row.tokens_out !== paired.tokens_out ||
      row.cost_usd !== paired.cost_usd || row.cached !== paired.cached;
  }).length;
  if (fallbackMismatches) {
    blockers.push(`bucket ${bucket}: ${fallbackMismatches} non-skip D rows differ from paired provider-cache control`);
  }
  const skipped = dRows.filter((row) => row.skipped);
  const unknownRules = skipped.filter((row) => !row.booster_rule || row.booster_rule === 'unknown-rule').length;
  if (mode === 'real' && unknownRules) blockers.push(`bucket ${bucket}: ${unknownRules} skipped rows lack rule attribution`);
  const scored = skipped.filter((row) => row.quality_pass !== null);
  if (mode === 'real' && scored.length !== skipped.length) {
    blockers.push(`bucket ${bucket}: ${skipped.length - scored.length} skipped rows lack quality evidence`);
  }
  const regressions = scored.filter((row) => row.quality_pass === false).length;
  const qualityRegressionRate = scored.length ? regressions / scored.length : skipped.length ? null : 0;
  if (mode === 'real' && qualityRegressionRate !== null && qualityRegressionRate > 0.02) {
    blockers.push(`bucket ${bucket}: quality regression ${(qualityRegressionRate * 100).toFixed(2)}% exceeds 2%`);
  }
  const errors = Object.values(grouped).flat().filter((row) => row.error).length;
  if (errors) blockers.push(`bucket ${bucket}: ${errors} provider error rows`);
  const bCost = grouped['provider-cache'].reduce((sum, row) => sum + row.cost_usd, 0);
  const dCost = dRows.reduce((sum, row) => sum + row.cost_usd, 0);
  const latency = dRows.filter((row) => !row.error).map((row) => row.latency_ms).sort((a, b) => a - b);
  const synthetic = dRows.filter((row) => row.source.toLowerCase().includes('synth')).length;
  return {
    bucket, prompts: promptIds.size,
    rowsByBaseline: Object.fromEntries(BASELINES.map((b) => [b, grouped[b].length])) as Record<BaselineKey, number>,
    errorRows: errors, providerCacheCostUsd: round(bCost), clawpipeCostUsd: round(dCost),
    incrementalSavingsPct: deltaPct(dCost, bCost), cheaperPairRate95: pairedSavingsCI(pairs),
    meanSavingsUsd95: meanSavingsCI(pairs), skipRate95: wilson95(skipped.length, dRows.length),
    qualityRegressionRate, latencyP50Ms: round(percentile(latency, 0.5)),
    latencyP95Ms: round(percentile(latency, 0.95)), syntheticShare: dRows.length ? synthetic / dRows.length : 0,
  };
}

export function buildDecisionReport(rows: BenchRow[], mode: 'mock' | 'real', runId: string): DecisionReport {
  const blockers: string[] = [];
  const warnings: string[] = [];
  if (mode === 'mock') blockers.push('mock-mode evidence cannot drive the product decision');
  if (rows.length === 0) blockers.push('run contains no rows');
  if (rows.some((row) => row.schema !== BENCH_ROW_SCHEMA_VERSION)) blockers.push('unsupported row schema');
  if (mode === 'real' && rows.some((row) => row.mock === true)) blockers.push('real report contains mock rows');
  const buckets = BUCKETS.map((bucket) => bucketReport(rows, bucket, mode, blockers));
  const bucketA = buckets.find((bucket) => bucket.bucket === 'a');
  if (mode === 'real' && (bucketA?.prompts ?? 0) < DECISION_MIN_BUCKET_A_PROMPTS) {
    blockers.push(`bucket a: fewer than ${DECISION_MIN_BUCKET_A_PROMPTS} prompts cannot bind the decision`);
  }
  for (const bucket of buckets) {
    if (bucket.prompts < 1000) warnings.push(`bucket ${bucket.bucket} has only ${bucket.prompts} prompts`);
  }
  const delta = bucketA?.incrementalSavingsPct ?? null;
  const decisionReady = blockers.length === 0 && delta !== null;
  const decision = !decisionReady ? 'not-ready' : delta >= 25 ? 'commit' : delta >= 10 ? 'library-first' : 'do-not-push';
  return { runId, mode, rowCount: rows.length, decisionReady, blockers, warnings, buckets, bucketADeltaPct: delta, decision };
}
