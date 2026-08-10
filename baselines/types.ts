/** Shared types for all four baselines. */

export interface BenchRequest {
  id: string;
  prompt: string;
  bucket: 'a' | 'b' | 'c';
  /** Source dataset identifier (e.g. 'cais/mmlu', 'synthetic'). Tracked through to JSONL outputs so summarize can compute real-vs-synthetic split. */
  source: string;
  expected_kind?: string;
}

export interface ProviderCallResult {
  /** Identifier of the baseline that produced this result. */
  baseline: 'A' | 'B' | 'C' | 'D';
  /** Provider + model used (or 'booster-skip' if D resolved locally). */
  provider: string;
  model: string;
  /** Token counts as reported by the provider, or 0 for skipped. */
  prompt_tokens: number;
  completion_tokens: number;
  /** USD cost computed from provider's published rate at run time. */
  cost_usd: number;
  /** True if a provider, exact-request gateway, or local cache returned the response. */
  cached: boolean;
  /** True if the Booster (Baseline D only) skipped the provider call entirely. */
  skipped: boolean;
  /** End-to-end latency in milliseconds. */
  latency_ms: number;
  /** The text the application would have seen. */
  output: string;
  /** Optional per-baseline diagnostic blob. */
  meta?: Record<string, unknown>;
  /** Error string when the call failed; output is "" in that case. */
  error?: string;
}

export interface Baseline {
  name: 'A' | 'B' | 'C' | 'D';
  description: string;
  call(req: BenchRequest, model: ModelChoice): Promise<ProviderCallResult>;
}

export type ProviderName = 'openai' | 'anthropic' | 'google' | 'deepseek';
export const MAX_OUTPUT_TOKENS = 1024;

export interface ModelChoice {
  provider: ProviderName;
  model: string;
}

/** Model menu for the benchmark — eight models, four providers. */
export const MODELS: ModelChoice[] = [
  { provider: 'openai',    model: 'gpt-5' },
  { provider: 'openai',    model: 'gpt-5-mini' },
  { provider: 'anthropic', model: 'claude-opus-4-7' },
  { provider: 'anthropic', model: 'claude-sonnet-4-6' },
  { provider: 'anthropic', model: 'claude-haiku-4-5' },
  { provider: 'google',    model: 'gemini-2.5-pro' },
  { provider: 'google',    model: 'gemini-2.5-flash' },
  { provider: 'deepseek',  model: 'deepseek-v4-flash' },
];

/** Retail standard-processing prices, USD/1M tokens, verified 2026-08-09. */
export const PRICING: Record<string, { input: number; output: number; cached_input?: number }> = {
  'gpt-5':              { input:   1.25, output: 10.00, cached_input:  0.125 },
  'gpt-5-mini':         { input:   0.25, output:  2.00, cached_input:  0.025 },
  'claude-opus-4-7':    { input:   5.00, output: 25.00, cached_input:  0.50 },
  'claude-sonnet-4-6':  { input:   3.00, output: 15.00, cached_input:  0.30 },
  'claude-haiku-4-5':   { input:   1.00, output:  5.00, cached_input:  0.10 },
  'gemini-2.5-pro':     { input:   1.25, output: 10.00, cached_input:  0.125 },
  'gemini-2.5-flash':   { input:   0.30, output:  2.50, cached_input:  0.03 },
  'deepseek-v4-flash':  { input:   0.14, output:  0.28, cached_input:  0.0028 },
};

export const PRICING_SOURCES = [
  'https://developers.openai.com/api/docs/models/gpt-5',
  'https://developers.openai.com/api/docs/models/gpt-5-mini',
  'https://platform.claude.com/docs/en/about-claude/pricing',
  'https://ai.google.dev/gemini-api/docs/pricing',
  'https://api-docs.deepseek.com/quick_start/pricing/',
] as const;

export function computeCost(model: string, inputTokens: number, outputTokens: number, cachedInput: boolean): number {
  const p = PRICING[model];
  if (!p) throw new Error(`pricing missing for ${model}`);
  const inRate = cachedInput && p.cached_input != null ? p.cached_input : p.input;
  return (inputTokens * inRate + outputTokens * p.output) / 1_000_000;
}
