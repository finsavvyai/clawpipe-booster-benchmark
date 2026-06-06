/** summarize-bucket-a.ts — fold a single Bucket-A JSONL run into a
 *  decision-rule-aligned markdown summary.
 *
 *  Reads results/<mode>/<run-id>.jsonl, groups rows by (bucket, baseline),
 *  computes Wilson 95% CI on skip rate and on the paired "clawpipe-full
 *  cheaper than provider-cache" proportion, and writes the result to
 *  results/<mode>/<run-id>-summary.md.
 *
 *  Why a new script: bench/summarize.ts walks the legacy per-file
 *  layout (`bucket-x-baseline-Y.jsonl`). The plan-§13 runner writes
 *  one consolidated JSONL per run with `bucket` and `baseline` fields,
 *  so we summarize over those fields directly.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { wilson95, pairedSavingsCI, meanSavingsCI, percentile } from '../bench/stats';
import type { BenchRow } from '../bench/types';

const file = process.argv[2];
if (!file) {
  console.error('usage: tsx scripts/summarize-bucket-a.ts <path-to-jsonl>');
  process.exit(1);
}

const path = resolve(file);
const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean);
const rows: BenchRow[] = lines.map((l) => JSON.parse(l));
const bucket = rows[0]?.bucket ?? 'a';
const mock = rows.some((r) => r.mock);

const byBaseline = new Map<string, BenchRow[]>();
for (const r of rows) {
  const list = byBaseline.get(r.baseline) ?? [];
  list.push(r);
  byBaseline.set(r.baseline, list);
}

function fmtPct(p: number): string { return (p * 100).toFixed(2) + '%'; }
function fmtPctCI(lo: number, hi: number): string { return `[${(lo * 100).toFixed(2)}%, ${(hi * 100).toFixed(2)}%]`; }
function fmtUsd(v: number): string { return '$' + v.toFixed(4); }

interface Agg {
  baseline: string;
  n: number;
  cost: number;
  costPer1K: number;
  skipRate: { p: number; lo: number; hi: number };
  cacheRate: { p: number; lo: number; hi: number };
  qualityPassRate: { p: number; lo: number; hi: number };
  p50Latency: number;
  p95Latency: number;
  meanLatency: number;
}

function agg(baseline: string, rs: BenchRow[]): Agg {
  const n = rs.length;
  const cost = rs.reduce((s, r) => s + (r.cost_usd ?? 0), 0);
  const skipped = rs.filter((r) => r.skipped).length;
  const cached = rs.filter((r) => r.cached).length;
  const qualityScored = rs.filter((r) => r.quality_pass !== null);
  const qualityPass = qualityScored.filter((r) => r.quality_pass === true).length;
  const lat = rs.map((r) => r.latency_ms).sort((a, b) => a - b);
  return {
    baseline,
    n,
    cost,
    costPer1K: n > 0 ? (cost / n) * 1000 : 0,
    skipRate: wilson95(skipped, n),
    cacheRate: wilson95(cached, n),
    qualityPassRate: wilson95(qualityPass, qualityScored.length),
    p50Latency: percentile(lat, 0.5),
    p95Latency: percentile(lat, 0.95),
    meanLatency: n > 0 ? lat.reduce((s, x) => s + x, 0) / n : 0,
  };
}

const ordered = ['raw', 'provider-cache', 'gateway-cache', 'clawpipe-full'];
const aggs = ordered
  .map((b) => byBaseline.get(b))
  .filter((rs): rs is BenchRow[] => Array.isArray(rs) && rs.length > 0)
  .map((rs) => agg(rs[0].baseline, rs));

// Paired comparison: clawpipe-full vs provider-cache.
const fullRows = byBaseline.get('clawpipe-full') ?? [];
const pcRows = byBaseline.get('provider-cache') ?? [];
const pcByPrompt = new Map(pcRows.map((r) => [r.prompt_id, r]));
const pairs: Array<{ control: number; treatment: number }> = [];
for (const f of fullRows) {
  const pc = pcByPrompt.get(f.prompt_id);
  if (!pc) continue;
  pairs.push({ control: pc.cost_usd, treatment: f.cost_usd });
}
const paired = pairedSavingsCI(pairs);
const meanSav = meanSavingsCI(pairs);

const fullAgg = aggs.find((a) => a.baseline === 'clawpipe-full');
const pcAgg = aggs.find((a) => a.baseline === 'provider-cache');
const incrementalPct =
  fullAgg && pcAgg && pcAgg.cost > 0 ? ((pcAgg.cost - fullAgg.cost) / pcAgg.cost) * 100 : null;

function decisionLabel(pct: number | null): string {
  if (pct === null) return 'n/a (no provider-cache baseline)';
  if (pct >= 25) return 'COMMIT (≥25%, plan §13)';
  if (pct >= 10) return 'LIBRARY-FIRST (10–25%, plan §13)';
  return 'DO-NOT-PUSH (<10%, plan §13)';
}

const md: string[] = [];
md.push(`# Bucket-A Benchmark Summary — ${path.split('/').pop()}`);
md.push('');
md.push(`**Mode:** ${mock ? 'MOCK (deterministic fixtures, every row carries `mock: true`)' : 'REAL'}`);
md.push(`**Bucket:** ${bucket.toUpperCase()}`);
md.push(`**Prompts per baseline:** ${fullAgg?.n ?? 'n/a'}`);
md.push(`**Source:** \`${path}\``);
md.push('');
md.push('## Per-baseline aggregates');
md.push('');
md.push('| Baseline | N | Total cost | Cost / 1K | Skip rate (Wilson 95%) | Cache rate (Wilson 95%) | p50 ms | p95 ms |');
md.push('|---|---|---|---|---|---|---|---|');
for (const a of aggs) {
  md.push(
    `| ${a.baseline} | ${a.n} | ${fmtUsd(a.cost)} | ${fmtUsd(a.costPer1K)} | ${fmtPct(a.skipRate.p)} ${fmtPctCI(a.skipRate.lo, a.skipRate.hi)} | ${fmtPct(a.cacheRate.p)} ${fmtPctCI(a.cacheRate.lo, a.cacheRate.hi)} | ${a.p50Latency.toFixed(0)} | ${a.p95Latency.toFixed(0)} |`,
  );
}
md.push('');
md.push('## Decision-rule input (clawpipe-full vs provider-cache)');
md.push('');
md.push(`- Incremental cost saving: **${incrementalPct === null ? 'n/a' : incrementalPct.toFixed(2) + '%'}**`);
md.push(`  - clawpipe-full total cost: ${fullAgg ? fmtUsd(fullAgg.cost) : 'n/a'}`);
md.push(`  - provider-cache total cost: ${pcAgg ? fmtUsd(pcAgg.cost) : 'n/a'}`);
md.push(`- Paired "clawpipe-full cheaper" rate (Wilson 95%): ${fmtPct(paired.p)} ${fmtPctCI(paired.lo, paired.hi)}`);
md.push(`- Mean per-prompt absolute savings (normal-approx 95%): ${fmtUsd(meanSav.mean)} [${fmtUsd(meanSav.lo)}, ${fmtUsd(meanSav.hi)}]`);
md.push(`- Decision per DECISION-RULE.md: **${decisionLabel(incrementalPct)}**`);
md.push('');
md.push('## Quality regression');
md.push('');
if (fullAgg) {
  md.push(`- clawpipe-full quality pass rate (Wilson 95%): ${fmtPct(fullAgg.qualityPassRate.p)} ${fmtPctCI(fullAgg.qualityPassRate.lo, fullAgg.qualityPassRate.hi)} on ${fullRows.filter((r) => r.quality_pass !== null).length} scored rows`);
}
md.push('');
md.push('## Notes');
md.push('');
if (mock) {
  md.push('- This is a MOCK-mode run. Every row carries `mock: true`. The cost numbers are derived from `mockProviderResponse` token estimates (`baselines/mock-fixtures.ts`) and are NOT representative of real provider billing. The skip rate IS the Booster\'s deterministic behaviour on the actual Bucket-A corpus.');
  md.push('- Real-mode rerun is gated on GROQ_API_KEY (not present in operator\'s vault as of 2026-06-06). The harness aborts at `bench/runner.ts:74` until that key is supplied.');
}
md.push('');

const outPath = path.replace(/\.jsonl$/, '-summary.md');
writeFileSync(outPath, md.join('\n'));
console.log(`wrote ${outPath}`);
console.log('');
console.log(md.join('\n'));
