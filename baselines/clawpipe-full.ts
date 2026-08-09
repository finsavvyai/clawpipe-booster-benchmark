/** clawpipe-full — Baseline D' (plan §13).
 *
 * Imports `Booster` from the pinned public `clawpipe-ai` package and uses all
 * default rule packs (the 29 packs registered in the SDK constructor:
 * core, string, text, data, datetime, math, code, stats, encoding, finance,
 * regex, format, color, dev, time, science, logic, misc, iso, crypto, aws,
 * markup, geometry, stringExtra, mathExtra, physics, chemistry, music,
 * financeExtra).
 *
 * In real mode this baseline also dispatches to a provider when Booster
 * returns null, so we measure the **full ClawPipe pipeline**, not just the
 * Booster skip rate. In mock mode the provider call is a deterministic
 * fixture (see runMockProviderCall) — clearly labelled `mock: true` on
 * every row.
 *
 * This is the baseline the decision rule (DECISION-RULE.md §1) is evaluated
 * against on Bucket A.
 */

import { Booster } from 'clawpipe-ai';
import type { BenchRow, ExecutedBenchRow } from '../bench/types';
import { BASELINE_LETTERS, BENCH_ROW_SCHEMA_VERSION, withObservedOutput } from '../bench/types';
import type { ModelChoice, ProviderCallResult } from './types';
import { computeCost } from './types';
import { baselineB } from './cached';
import { mockProviderResponse } from './mock-fixtures';

const booster = new Booster();

export interface ClawpipeFullOpts {
  /** When true, the provider-call fallback returns a deterministic fixture
   *  (token counts derived from prompt length, output is a tagged string).
   *  Used by `bench:mock`; never by `bench:real`. */
  mock: boolean;
  /** The already-observed provider-cache control for this prompt/model. Reuse
   *  prevents the control request from warming the treatment's cache. */
  providerFallback?: ProviderCallResult;
}

export async function runClawpipeFull(
  prompt: string,
  promptId: string,
  bucket: 'a' | 'b' | 'c',
  source: string,
  model: ModelChoice,
  opts: ClawpipeFullOpts,
): Promise<ExecutedBenchRow> {
  const t0 = Date.now();
  const ts = new Date().toISOString();
  let skipped = false;
  let output = '';
  let boosterRule: string | undefined;
  try {
    const detailed = (booster as Booster & {
      tryResolveWithRule?: (input: string) => { output: string; rule: string } | null;
    }).tryResolveWithRule?.(prompt);
    const localAnswer = detailed?.output ?? booster.tryResolve(prompt);
    if (localAnswer != null) {
      skipped = true;
      output = localAnswer;
      boosterRule = detailed?.rule ?? 'unknown-rule';
      return withObservedOutput({
        schema: BENCH_ROW_SCHEMA_VERSION,
        prompt_id: promptId,
        bucket,
        baseline: 'clawpipe-full',
        baseline_letter: BASELINE_LETTERS['clawpipe-full'],
        provider: 'booster-local',
        model: 'booster',
        tokens_in: 0,
        tokens_out: 0,
        cost_usd: 0,
        latency_ms: Date.now() - t0,
        cached: false,
        skipped: true,
        quality_pass: null,
        quality_method: 'none',
        timestamp: ts,
        source,
        mock: opts.mock,
        booster_rule: boosterRule,
      }, output);
    }
    // Fallback path: not a Booster match. In mock mode use the fixture;
    // in real mode dispatch through the same provider-cache baseline so
    // clawpipe-full vs provider-cache are an apples-to-apples comparison
    // on the residual traffic.
    if (opts.providerFallback) {
      const passthrough = opts.providerFallback;
      return withObservedOutput({
        schema: BENCH_ROW_SCHEMA_VERSION,
        prompt_id: promptId,
        bucket,
        baseline: 'clawpipe-full',
        baseline_letter: BASELINE_LETTERS['clawpipe-full'],
        provider: passthrough.provider,
        model: passthrough.model,
        tokens_in: passthrough.prompt_tokens,
        tokens_out: passthrough.completion_tokens,
        cost_usd: passthrough.cost_usd,
        latency_ms: passthrough.latency_ms,
        cached: passthrough.cached,
        skipped: false,
        quality_pass: null,
        quality_method: 'none',
        timestamp: ts,
        source,
        mock: opts.mock,
        error: passthrough.error,
      }, passthrough.output);
    }
    if (opts.mock) {
      const r = mockProviderResponse(prompt, model);
      output = r.text;
      return withObservedOutput({
        schema: BENCH_ROW_SCHEMA_VERSION,
        prompt_id: promptId,
        bucket,
        baseline: 'clawpipe-full',
        baseline_letter: BASELINE_LETTERS['clawpipe-full'],
        provider: model.provider,
        model: model.model,
        tokens_in: r.pIn,
        tokens_out: r.pOut,
        cost_usd: computeCost(model.model, r.pIn, r.pOut, false),
        latency_ms: Date.now() - t0,
        cached: false,
        skipped: false,
        quality_pass: null,
        quality_method: 'none',
        timestamp: ts,
        source,
        mock: true,
      }, output);
    }
    // Direct callers may not have a paired control. The canonical runner does;
    // this fallback exists for isolated use and is not decision-reportable.
    const passthrough = await baselineB.call(
      { id: promptId, prompt, bucket, source },
      model,
    );
    return withObservedOutput({
      schema: BENCH_ROW_SCHEMA_VERSION,
      prompt_id: promptId,
      bucket,
      baseline: 'clawpipe-full',
      baseline_letter: BASELINE_LETTERS['clawpipe-full'],
      provider: model.provider,
      model: model.model,
      tokens_in: passthrough.prompt_tokens,
      tokens_out: passthrough.completion_tokens,
      cost_usd: passthrough.cost_usd,
      latency_ms: passthrough.latency_ms,
      cached: passthrough.cached,
      skipped: false,
      quality_pass: null,
      quality_method: 'none',
      timestamp: ts,
      source,
      mock: false,
      error: passthrough.error,
    }, passthrough.output);
  } catch (e) {
    return withObservedOutput({
      schema: BENCH_ROW_SCHEMA_VERSION,
      prompt_id: promptId,
      bucket,
      baseline: 'clawpipe-full',
      baseline_letter: BASELINE_LETTERS['clawpipe-full'],
      provider: model.provider,
      model: model.model,
      tokens_in: 0,
      tokens_out: 0,
      cost_usd: 0,
      latency_ms: Date.now() - t0,
      cached: false,
      skipped,
      quality_pass: null,
      quality_method: 'none',
      timestamp: ts,
      source,
      mock: opts.mock,
      error: (e as Error).message,
    }, '');
  }
}

/** Exposed for tests / introspection. Asserts the SDK gave us a populated
 *  rule library — guards against a future SDK refactor that ships zero
 *  default rules. */
export function getBoosterRuleCount(): number {
  return booster.ruleCount;
}
