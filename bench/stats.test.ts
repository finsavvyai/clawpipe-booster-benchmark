/** stats.test.ts — Wilson 95% CI math + paired-savings + percentile. */

import { describe, it, expect } from 'vitest';
import { wilson95, pairedSavingsCI, meanSavingsCI, percentile } from './stats';

describe('wilson95', () => {
  it('returns zero CI when n=0', () => {
    const ci = wilson95(0, 0);
    expect(ci).toEqual({ lo: 0, hi: 0, p: 0, n: 0 });
  });

  it('returns a degenerate-but-wide CI when n=1', () => {
    const ci0 = wilson95(0, 1);
    expect(ci0.p).toBe(0);
    expect(ci0.lo).toBe(0);
    expect(ci0.hi).toBeGreaterThan(0.7);
    const ci1 = wilson95(1, 1);
    expect(ci1.p).toBe(1);
    expect(ci1.hi).toBe(1);
    expect(ci1.lo).toBeLessThan(0.3);
  });

  it('matches published reference for n=100, k=50', () => {
    // Wilson 95% CI for 50/100: [0.4038, 0.5962] (Brown/Cai/DasGupta 2001 Table 2).
    const ci = wilson95(50, 100);
    expect(ci.p).toBe(0.5);
    expect(ci.lo).toBeCloseTo(0.4038, 3);
    expect(ci.hi).toBeCloseTo(0.5962, 3);
  });

  it('handles extreme proportion (k=99, n=100) without exceeding [0,1]', () => {
    const ci = wilson95(99, 100);
    expect(ci.lo).toBeGreaterThan(0.9);
    expect(ci.hi).toBeLessThanOrEqual(1);
    expect(ci.hi).toBeGreaterThanOrEqual(ci.p);
  });

  it('throws when successes > n', () => {
    expect(() => wilson95(11, 10)).toThrow(RangeError);
  });

  it('throws when successes is negative', () => {
    expect(() => wilson95(-1, 10)).toThrow(RangeError);
  });
});

describe('pairedSavingsCI', () => {
  it('returns zero CI for empty pairs', () => {
    expect(pairedSavingsCI([])).toEqual({ lo: 0, hi: 0, p: 0, n: 0 });
  });

  it('counts treatment-cheaper-than-control pairs', () => {
    const pairs = [
      { control: 1, treatment: 0.5 }, // savings
      { control: 1, treatment: 0.5 }, // savings
      { control: 1, treatment: 1.5 }, // no savings
      { control: 1, treatment: 1 },   // tie (not counted)
    ];
    const ci = pairedSavingsCI(pairs);
    expect(ci.n).toBe(4);
    expect(ci.p).toBe(0.5);
  });
});

describe('meanSavingsCI', () => {
  it('returns zero on empty', () => {
    expect(meanSavingsCI([])).toEqual({ mean: 0, lo: 0, hi: 0, n: 0 });
  });

  it('degenerate-CI on n=1', () => {
    const r = meanSavingsCI([{ control: 1, treatment: 0 }]);
    expect(r).toEqual({ mean: 1, lo: 1, hi: 1, n: 1 });
  });

  it('computes mean difference and a finite CI for n>=2', () => {
    // Two distinct savings values so the variance is > 0.
    const r = meanSavingsCI([
      { control: 1, treatment: 0 },     // saving = 1
      { control: 3, treatment: 1 },     // saving = 2
    ]);
    expect(r.mean).toBe(1.5);
    expect(r.lo).toBeLessThan(r.mean);
    expect(r.hi).toBeGreaterThan(r.mean);
  });

  it('CI collapses to mean when variance is exactly zero', () => {
    // Two identical savings -> variance 0 -> degenerate but valid CI.
    const r = meanSavingsCI([
      { control: 1, treatment: 0 },
      { control: 2, treatment: 1 },
    ]);
    expect(r.mean).toBe(1);
    expect(r.lo).toBe(1);
    expect(r.hi).toBe(1);
  });
});

describe('percentile', () => {
  it('returns 0 on empty array', () => {
    expect(percentile([], 0.5)).toBe(0);
  });
  it('interpolates between adjacent ranks', () => {
    expect(percentile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(percentile([1, 2, 3, 4], 0.5)).toBeCloseTo(2.5, 5);
  });
  it('clamps to bounds', () => {
    expect(percentile([10, 20], 0)).toBe(10);
    expect(percentile([10, 20], 1)).toBe(20);
  });
});
