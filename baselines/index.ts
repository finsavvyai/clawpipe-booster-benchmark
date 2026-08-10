/** Baseline registry — plan §13 names + back-compat A/B/C/D letters. */

import { baselineA } from './raw';
import { baselineB } from './cached';
import { baselineC } from './cf-gateway';
import { baselineD } from './clawpipe';
import { runRaw } from './raw-baseline';
import { runProviderCache } from './provider-cache';
import { runGatewayCache } from './gateway-cache';
import { runClawpipeFull } from './clawpipe-full';
import type { Baseline } from './types';
import type { CorpusRow, BaselineKey, ExecutedBenchRow } from '../bench/types';
import type { ModelChoice, ProviderCallResult } from './types';

/** Letter-coded registry (back compat with run.ts and methodology v1.0). */
export const BASELINES: Record<'A' | 'B' | 'C' | 'D', Baseline> = {
  A: baselineA,
  B: baselineB,
  C: baselineC,
  D: baselineD,
};

export interface RunBaselineOpts {
  mock: boolean;
  /** Paired Baseline B observation. Baseline D reuses it on a Booster miss so
   *  execution order cannot warm a cache or introduce a second model sample. */
  providerFallback?: ProviderCallResult;
}

/** Plan §13 dispatcher: name -> runner. Every runner returns BenchRow.
 *  This is the entry point the new bench/runner.ts uses. */
export async function runBaseline(
  baseline: BaselineKey,
  row: CorpusRow,
  model: ModelChoice,
  opts: RunBaselineOpts,
): Promise<ExecutedBenchRow> {
  switch (baseline) {
    case 'raw':
      return runRaw(row, model, opts);
    case 'provider-cache':
      return runProviderCache(row, model, opts);
    case 'gateway-cache':
      return runGatewayCache(row, model, opts);
    case 'clawpipe-full':
      return runClawpipeFull(row.prompt, row.id, row.bucket, row.source, model, opts);
    default: {
      const _exhaust: never = baseline;
      throw new Error(`unknown baseline: ${String(_exhaust)}`);
    }
  }
}

export type { Baseline, BenchRequest, ProviderCallResult, ModelChoice } from './types';
export { MODELS, PRICING, computeCost } from './types';
export { getBoosterRuleCount } from './clawpipe-full';
