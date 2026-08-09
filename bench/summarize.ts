import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDecisionReport } from './report';
import type { BenchRow } from './types';

function arg(name: string): string | undefined {
  return process.argv.slice(2).find((value) => value.startsWith(`--${name}=`))?.split('=')[1];
}

function readRows(path: string): BenchRow[] {
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).map((line, index) => {
    try { return JSON.parse(line) as BenchRow; }
    catch { throw new Error(`invalid JSONL at line ${index + 1}`); }
  });
}

function percent(value: number | null): string {
  return value === null ? 'n/a' : `${(value * 100).toFixed(2)}%`;
}

function markdown(report: ReturnType<typeof buildDecisionReport>): string {
  const lines = [
    '# Booster Benchmark — Decision Report', '',
    `Run: \`${report.runId}\``, `Mode: **${report.mode.toUpperCase()}**`,
    `Decision ready: **${report.decisionReady ? 'YES' : 'NO'}**`,
    `Bound decision: **${report.decision}**`, '',
  ];
  if (report.blockers.length) lines.push('## Blockers', '', ...report.blockers.map((v) => `- ${v}`), '');
  if (report.warnings.length) lines.push('## Warnings', '', ...report.warnings.map((v) => `- ${v}`), '');
  lines.push('## Per-bucket evidence', '',
    '| Bucket | Prompts | D vs B | Skip rate (95% CI) | Quality regression | Errors | D p50 / p95 | Synthetic |',
    '|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const b of report.buckets) {
    const skip = `${percent(b.skipRate95.p)} (${percent(b.skipRate95.lo)}–${percent(b.skipRate95.hi)})`;
    lines.push(`| ${b.bucket.toUpperCase()} | ${b.prompts} | ${b.incrementalSavingsPct?.toFixed(2) ?? 'n/a'}% | ${skip} | ${percent(b.qualityRegressionRate)} | ${b.errorRows} | ${b.latencyP50Ms} / ${b.latencyP95Ms} ms | ${percent(b.syntheticShare)} |`);
  }
  lines.push('', 'The binding decision uses Bucket A `clawpipe-full` versus `provider-cache` only. Mock reports and incomplete/error-bearing runs cannot trigger it.', '');
  return lines.join('\n');
}

function main(): void {
  const mode = arg('mode');
  const runId = arg('run');
  if ((mode !== 'mock' && mode !== 'real') || !runId) {
    throw new Error('usage: npm run summarize -- --mode=<mock|real> --run=<run-id>');
  }
  const dir = join(import.meta.dirname, '..', 'results', mode);
  const input = join(dir, `${runId}.jsonl`);
  if (!existsSync(input)) throw new Error(`missing run: ${input}`);
  const report = buildDecisionReport(readRows(input), mode, runId);
  writeFileSync(join(dir, `${runId}-decision.json`), JSON.stringify(report, null, 2));
  writeFileSync(join(dir, `${runId}-summary.md`), markdown(report));
  console.log(markdown(report));
  if (mode === 'real' && !report.decisionReady) process.exitCode = 3;
}

main();
