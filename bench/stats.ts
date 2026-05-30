/** stats.ts — confidence interval math used by summarize + tests.
 *
 * Wilson score 95% interval for proportions (skip rate, cache rate) is more
 * accurate than the normal approximation for small N or extreme p, which is
 * the regime we live in until full N is collected. The same routine is used
 * for the incremental-savings metric by treating "cost reduced vs baseline"
 * as a per-request Bernoulli outcome and computing a paired CI.
 *
 * Reference: Brown, Cai & DasGupta (2001), "Interval Estimation for a
 * Binomial Proportion", Statistical Science 16(2), 101–133.
 */

const Z_95 = 1.959963984540054; // 97.5th percentile of N(0,1)

export interface CI {
  lo: number;
  hi: number;
  /** point estimate */
  p: number;
  /** sample size used */
  n: number;
}

/** Wilson 95% CI for a proportion successes/n. */
export function wilson95(successes: number, n: number): CI {
  if (n <= 0) return { lo: 0, hi: 0, p: 0, n: 0 };
  if (successes < 0 || successes > n) {
    throw new RangeError(`wilson95: successes (${successes}) out of [0, ${n}]`);
  }
  const z = Z_95;
  const p = successes / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return {
    lo: clamp01(center - margin),
    hi: clamp01(center + margin),
    p,
    n,
  };
}

/** Paired difference Wilson CI for "treatment cheaper than control" rate.
 *  Each pair contributes 1 if treatment_cost < control_cost, 0 otherwise.
 *  This is the metric used for incremental-savings reporting per plan §13. */
export function pairedSavingsCI(
  pairs: ReadonlyArray<{ control: number; treatment: number }>,
): CI {
  const n = pairs.length;
  if (n === 0) return { lo: 0, hi: 0, p: 0, n: 0 };
  let successes = 0;
  for (const { control, treatment } of pairs) {
    if (treatment < control) successes++;
  }
  return wilson95(successes, n);
}

/** Mean absolute savings with normal-approx 95% CI on the mean. Used as a
 *  secondary report alongside the proportion CI. */
export function meanSavingsCI(
  pairs: ReadonlyArray<{ control: number; treatment: number }>,
): { mean: number; lo: number; hi: number; n: number } {
  const n = pairs.length;
  if (n === 0) return { mean: 0, lo: 0, hi: 0, n: 0 };
  const diffs = pairs.map((p) => p.control - p.treatment);
  const mean = diffs.reduce((s, x) => s + x, 0) / n;
  if (n === 1) return { mean, lo: mean, hi: mean, n };
  const variance = diffs.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1);
  const se = Math.sqrt(variance / n);
  return { mean, lo: mean - Z_95 * se, hi: mean + Z_95 * se, n };
}

/** Percentile (linear interpolation across pre-sorted array). */
export function percentile(sortedAsc: ReadonlyArray<number>, p: number): number {
  if (sortedAsc.length === 0) return 0;
  if (p <= 0) return sortedAsc[0];
  if (p >= 1) return sortedAsc[sortedAsc.length - 1];
  const idx = (sortedAsc.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  const frac = idx - lo;
  return sortedAsc[lo] * (1 - frac) + sortedAsc[hi] * frac;
}

function clamp01(x: number): number {
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}
