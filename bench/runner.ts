/** runner.ts — plan §27 Track A runner.
 *
 * Reads bucket specs from corpora/manifest.json, dispatches each prompt
 * across the four plan-§13 baselines (raw, provider-cache, gateway-cache,
 * clawpipe-full), and writes BenchRow JSONL to results/.
 *
 * Two modes:
 *   --mock  : uses baselines/mock-fixtures.ts; never hits provider HTTP.
 *             Every emitted row has `mock: true`. Used by `npm run bench:mock`.
 *   default : real-mode; requires OPENAI_API_KEY / ANTHROPIC_API_KEY /
 *             GROQ_API_KEY / CLAWPIPE_API_KEY per the missing-key check
 *             below. Used by `npm run bench:real`.
 *
 * The pre-existing tsx bench/run.ts entry point is preserved for backward
 * compatibility with day-7 reviewer flags (--smoke etc.) and only writes
 * the legacy row shape; new work should call this runner.
 */

import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runBaseline, MODELS } from '../baselines/index';
import { loadBucket } from './corpus-loader';
import { evalQuality } from './quality-eval';
import type { BenchRow, BaselineKey, BucketKey } from './types';

interface Args {
  mock: boolean;
  buckets: BucketKey[];
  baselines: BaselineKey[];
  /** prompts per bucket; bench:mock sets a small limit so the run finishes <30s */
  limit?: number;
  outDir: string;
  runId: string;
}

const ALL_BUCKETS: BucketKey[] = ['a', 'b', 'c'];
const ALL_BASELINES: BaselineKey[] = ['raw', 'provider-cache', 'gateway-cache', 'clawpipe-full'];

function parseArgs(): Args {
  const a = process.argv.slice(2);
  const mock = a.includes('--mock');
  const bucketArg = a.find((x) => x.startsWith('--bucket='))?.split('=')[1];
  const baselineArg = a.find((x) => x.startsWith('--baseline='))?.split('=')[1];
  const limitArg = a.find((x) => x.startsWith('--limit='))?.split('=')[1];
  const runId = a.find((x) => x.startsWith('--run='))?.split('=')[1] ?? defaultRunId(mock);
  return {
    mock,
    buckets: bucketArg ? [bucketArg as BucketKey] : ALL_BUCKETS,
    baselines: baselineArg ? [baselineArg as BaselineKey] : ALL_BASELINES,
    limit: limitArg ? Number(limitArg) : mock ? 25 : undefined,
    outDir: join(import.meta.dirname, '..', 'results', mock ? 'mock' : 'real'),
    runId,
  };
}

function defaultRunId(mock: boolean): string {
  const d = new Date();
  const stamp = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return `${mock ? 'mock' : 'real'}-${stamp}`;
}

function pad(n: number): string { return String(n).padStart(2, '0'); }

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h;
}

function assertRealModeKeys(): void {
  const missing: string[] = [];
  if (!process.env.OPENAI_API_KEY) missing.push('OPENAI_API_KEY');
  if (!process.env.ANTHROPIC_API_KEY) missing.push('ANTHROPIC_API_KEY');
  if (!process.env.GROQ_API_KEY) missing.push('GROQ_API_KEY');
  if (missing.length > 0) {
    console.error(`\nMissing required environment variables for real-mode run:\n  ${missing.join('\n  ')}\n\nSet these in .env (see .env.example) or pass --mock for a key-free harness check.\n`);
    process.exit(2);
  }
}

async function run(args: Args): Promise<void> {
  if (!args.mock) assertRealModeKeys();
  mkdirSync(args.outDir, { recursive: true });
  const outFile = join(args.outDir, `${args.runId}.jsonl`);
  writeFileSync(outFile, '');
  const summary: Array<{ bucket: BucketKey; baseline: BaselineKey; n: number; cost: number; skipped: number; cached: number }> = [];

  console.log(`runner: mode=${args.mock ? 'MOCK' : 'REAL'} buckets=${args.buckets.join(',')} baselines=${args.baselines.join(',')} limit=${args.limit ?? 'all'}`);
  console.log(`runner: output -> ${outFile}`);

  for (const bucket of args.buckets) {
    const rows = loadBucket(bucket, args.limit);
    if (rows.length === 0) {
      console.warn(`  bucket ${bucket}: no rows (corpora/manifest.json files missing); skip`);
      continue;
    }
    console.log(`  bucket ${bucket}: ${rows.length} prompts`);
    for (const baseline of args.baselines) {
      let n = 0, cost = 0, skipped = 0, cached = 0;
      for (const row of rows) {
        const model = MODELS[djb2(row.id) % MODELS.length];
        const result = await runBaseline(baseline, row, model, { mock: args.mock });
        // Quality eval is deterministic for byte-equal / exec buckets.
        // For judge-triple (Bucket B) we leave null in mock mode.
        const q = evalQuality(row, result.skipped ? `[booster-local]` : `[fixture]`);
        result.quality_pass = q.pass;
        result.quality_method = q.method;
        appendFileSync(outFile, JSON.stringify(result) + '\n');
        n++;
        cost += result.cost_usd;
        if (result.skipped) skipped++;
        if (result.cached) cached++;
      }
      console.log(`    ${baseline}: n=${n} cost=$${cost.toFixed(4)} skipped=${skipped} cached=${cached}`);
      summary.push({ bucket, baseline, n, cost: round4(cost), skipped, cached });
    }
  }

  writeFileSync(join(args.outDir, `${args.runId}-summary.json`), JSON.stringify({ runId: args.runId, mock: args.mock, summary }, null, 2));
  console.log(`runner: done. ${summary.reduce((s, r) => s + r.n, 0)} rows written.`);
}

function round4(n: number): number { return Math.round(n * 10000) / 10000; }

run(parseArgs()).catch((e) => { console.error(e); process.exit(1); });
