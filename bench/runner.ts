/** runner.ts — plan §27 Track A runner.
 *
 * Reads bucket specs from corpora/manifest.json, dispatches each prompt
 * across the four plan-§13 baselines (raw, provider-cache, gateway-cache,
 * clawpipe-full), and writes BenchRow JSONL to results/.
 *
 * Two modes:
 *   --mock  : uses baselines/mock-fixtures.ts; never hits provider HTTP.
 *             Every emitted row has `mock: true`. Used by `npm run bench:mock`.
 *   default : real-mode; requires the four provider keys and, when Baseline C
 *             is selected, Cloudflare AI Gateway identifiers. Used by
 *             `npm run bench:real`.
 */

import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runBaseline, MODELS } from '../baselines/index';
import { loadBucket } from './corpus-loader';
import { byteEqual, scoreQuality } from './quality';
import type { ProviderCallResult } from '../baselines/types';
import { OBSERVED_OUTPUT } from './types';
import type { BaselineKey, BucketKey, CorpusRow, ExecutedBenchRow } from './types';

interface Args {
  mock: boolean;
  buckets: BucketKey[];
  baselines: BaselineKey[];
  /** prompts per bucket; bench:mock sets a small limit so the run finishes <30s */
  limit?: number;
  outDir: string;
  runId: string;
  spendCapUsd: number;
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
    spendCapUsd: mock ? Number.POSITIVE_INFINITY : readSpendCap(),
  };
}

function readSpendCap(): number {
  const cap = Number(process.env.BENCH_SPEND_CAP_USD ?? '80');
  if (!Number.isFinite(cap) || cap <= 0) throw new Error('BENCH_SPEND_CAP_USD must be a positive number');
  return cap;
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

export function requiredRealModeKeys(baselines: BaselineKey[]): string[] {
  const keys = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GOOGLE_API_KEY', 'DEEPSEEK_API_KEY'];
  if (baselines.includes('gateway-cache')) keys.push('CF_ACCOUNT_ID', 'CF_AI_GATEWAY_ID');
  return keys;
}

export function missingRealModeKeys(
  baselines: BaselineKey[], env: NodeJS.ProcessEnv = process.env,
): string[] {
  return requiredRealModeKeys(baselines).filter((key) => !env[key]);
}

function assertRealModeKeys(baselines: BaselineKey[]): void {
  const missing = missingRealModeKeys(baselines);
  if (missing.length > 0) {
    throw new Error(`Missing real-mode secret-manager values:\n  ${missing.join('\n  ')}`);
  }
}

function providerResult(row: ExecutedBenchRow): ProviderCallResult {
  return {
    baseline: row.baseline_letter,
    provider: row.provider,
    model: row.model,
    prompt_tokens: row.tokens_in,
    completion_tokens: row.tokens_out,
    cost_usd: row.cost_usd,
    cached: row.cached,
    skipped: row.skipped,
    latency_ms: row.latency_ms,
    output: row[OBSERVED_OUTPUT],
    error: row.error,
  };
}

async function scoreSkippedRow(
  input: CorpusRow, candidate: ExecutedBenchRow, reference?: ProviderCallResult,
): Promise<void> {
  if (!candidate.skipped || !reference || reference.error) return;
  if (candidate.mock) {
    candidate.quality_method = input.bucket === 'b' ? 'judge-triple' : 'byte-equal';
    return;
  }
  if (input.bucket === 'b') {
    const scored = await scoreQuality('b', input.prompt, reference, providerResult(candidate));
    candidate.quality_pass = !scored.regression;
    candidate.quality_method = 'judge-triple';
    candidate.quality_judges = scored.verdicts?.map((vote) => ({
      judge: vote.judge, agree: vote.agree, error: vote.error,
    }));
    return;
  }
  candidate.quality_pass = byteEqual(reference.output, candidate[OBSERVED_OUTPUT]);
  candidate.quality_method = 'byte-equal';
}

async function run(args: Args): Promise<void> {
  if (!args.mock) assertRealModeKeys(args.baselines);
  mkdirSync(args.outDir, { recursive: true });
  const outFile = join(args.outDir, `${args.runId}.jsonl`);
  writeFileSync(outFile, '');
  const summary: Array<{ bucket: BucketKey; baseline: BaselineKey; n: number; cost: number; skipped: number; cached: number }> = [];
  let spentUsd = 0;

  console.log(`runner: mode=${args.mock ? 'MOCK' : 'REAL'} buckets=${args.buckets.join(',')} baselines=${args.baselines.join(',')} limit=${args.limit ?? 'all'}`);
  console.log(`runner: output -> ${outFile}`);

  for (const bucket of args.buckets) {
    const rows = loadBucket(bucket, args.limit);
    const providerCache = new Map<string, ProviderCallResult>();
    if (rows.length === 0) {
      console.warn(`  bucket ${bucket}: no rows (corpora/manifest.json files missing); skip`);
      continue;
    }
    console.log(`  bucket ${bucket}: ${rows.length} prompts`);
    for (const baseline of args.baselines) {
      let n = 0, cost = 0, skipped = 0, cached = 0;
      for (const row of rows) {
        if (!args.mock && spentUsd >= args.spendCapUsd) {
          throw new Error(`Spend cap reached at $${spentUsd.toFixed(4)}; partial run is not decision-ready`);
        }
        const model = MODELS[djb2(row.id) % MODELS.length];
        const pairedControl = providerCache.get(row.id);
        const result = await runBaseline(baseline, row, model, {
          mock: args.mock,
          providerFallback: baseline === 'clawpipe-full' ? pairedControl : undefined,
        });
        if (baseline === 'provider-cache' && !result.error) {
          providerCache.set(row.id, providerResult(result));
        }
        if (baseline === 'clawpipe-full') {
          await scoreSkippedRow(row, result, providerCache.get(row.id));
        }
        appendFileSync(outFile, JSON.stringify(result) + '\n');
        n++;
        cost += result.cost_usd;
        // A reused D fallback carries the modeled production cost but caused no
        // second provider charge during this benchmark execution.
        if (!(baseline === 'clawpipe-full' && pairedControl && !result.skipped)) {
          spentUsd += result.cost_usd;
        }
        if (result.skipped) skipped++;
        if (result.cached) cached++;
      }
      console.log(`    ${baseline}: n=${n} cost=$${cost.toFixed(4)} skipped=${skipped} cached=${cached}`);
      summary.push({ bucket, baseline, n, cost: round4(cost), skipped, cached });
    }
  }

  writeFileSync(join(args.outDir, `${args.runId}-summary.json`), JSON.stringify({
    runId: args.runId, mock: args.mock, spentUsd: round4(spentUsd),
    spendCapUsd: Number.isFinite(args.spendCapUsd) ? args.spendCapUsd : null, summary,
  }, null, 2));
  console.log(`runner: done. ${summary.reduce((s, r) => s + r.n, 0)} rows written.`);
}

function round4(n: number): number { return Math.round(n * 10000) / 10000; }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(parseArgs()).catch((e) => { console.error(e); process.exit(1); });
}
