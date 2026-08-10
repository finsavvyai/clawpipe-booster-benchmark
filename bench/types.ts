/** types.ts — canonical row schema for every JSONL row the benchmark emits.
 *
 * Acceptance-checklist item #8: every row self-describes its bucket, baseline,
 * cost, tokens, latency, quality, and timestamp. The same shape is enforced
 * across mock-mode and real-mode runs.
 *
 * Schema version is bumped only with a documented diff in METHODOLOGY.md.
 */

export const BENCH_ROW_SCHEMA_VERSION = '1.1.0' as const;

/** Plan-§13 baseline names. Letter codes (A/B/C/D) preserved internally for
 *  cross-reference with METHODOLOGY.md v1.0 tables. */
export type BaselineKey = 'raw' | 'provider-cache' | 'gateway-cache' | 'clawpipe-full';
export const BASELINE_LETTERS: Record<BaselineKey, 'A' | 'B' | 'C' | 'D'> = {
  raw: 'A',
  'provider-cache': 'B',
  'gateway-cache': 'C',
  'clawpipe-full': 'D',
};

export type BucketKey = 'a' | 'b' | 'c';

export const BUCKET_LABELS: Record<BucketKey, string> = {
  a: 'agent-coding',
  b: 'saas-chatbot-rag',
  c: 'structured-extraction',
};

export interface BenchRow {
  /** schema version of this row */
  schema: typeof BENCH_ROW_SCHEMA_VERSION;
  /** identifier of the originating prompt (matches the corpus row id) */
  prompt_id: string;
  /** workload bucket: a=agent-coding, b=saas-chatbot-rag, c=structured-extraction */
  bucket: BucketKey;
  /** plan-§13 baseline name */
  baseline: BaselineKey;
  /** plan-§13 baseline letter (A/B/C/D) preserved for backward compat */
  baseline_letter: 'A' | 'B' | 'C' | 'D';
  /** provider used, or 'booster-local' when Booster resolved without a call */
  provider: string;
  /** model used, or 'booster' when Booster resolved without a call */
  model: string;
  /** input tokens (0 when Booster skipped) */
  tokens_in: number;
  /** output tokens (0 when Booster skipped) */
  tokens_out: number;
  /** USD cost computed from PRICING * tokens; 0 when Booster skipped or cache hit */
  cost_usd: number;
  /** end-to-end latency in milliseconds (Booster path includes rule-match time) */
  latency_ms: number;
  /** true when a cache (provider prompt-cache, gateway cache, or local hash cache) returned */
  cached: boolean;
  /** true when Booster resolved the prompt locally (clawpipe-full baseline only) */
  skipped: boolean;
  /** per-bucket quality assertion result; null when no reference available */
  quality_pass: boolean | null;
  /** how quality was scored (see bench/quality-eval.ts) */
  quality_method: 'byte-equal' | 'json-shape' | 'exec' | 'judge-triple' | 'none';
  /** Blinded judge votes for a skipped Bucket B row; raw responses are never stored. */
  quality_judges?: Array<{ judge: string; agree: boolean; error?: string }>;
  /** ISO-8601 timestamp of when this row was produced */
  timestamp: string;
  /** source dataset / manifest id (e.g. 'cais/mmlu', 'synthetic-codeagent', 'handauthored-chat-b') */
  source: string;
  /** present in mock-mode runs; absent in real-mode */
  mock?: boolean;
  /** booster rule id when skipped; otherwise undefined */
  booster_rule?: string;
  /** error string if the call failed; cost/tokens are 0 in that case */
  error?: string;
}

/** Provider/local output retained only in memory for paired quality scoring.
 * Symbols are intentionally omitted by JSON.stringify, so public result rows
 * never gain a large or potentially sensitive response field. */
export const OBSERVED_OUTPUT = Symbol('observed-output');

export type ExecutedBenchRow = BenchRow & {
  [OBSERVED_OUTPUT]: string;
};

export function withObservedOutput(row: BenchRow, output: string): ExecutedBenchRow {
  return Object.assign(row, { [OBSERVED_OUTPUT]: output });
}

/** Minimal corpus row shape every bucket loader must produce. */
export interface CorpusRow {
  id: string;
  bucket: BucketKey;
  source: string;
  prompt: string;
  /** reference output for quality eval — string or structured */
  reference?: unknown;
  /** what quality method should be used for this row */
  quality_method?: BenchRow['quality_method'];
  /** when defined, an exec-eval test harness can use this */
  exec_assertions?: string[];
}

/** Type guard used by JSONL loaders to drop malformed rows safely. */
export function isBenchRow(v: unknown): v is BenchRow {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.prompt_id === 'string' &&
    typeof r.bucket === 'string' &&
    typeof r.baseline === 'string' &&
    typeof r.cost_usd === 'number' &&
    typeof r.latency_ms === 'number'
  );
}
