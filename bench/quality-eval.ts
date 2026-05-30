/** quality-eval.ts — per-bucket assertion functions invoked by the runner.
 *
 * Bucket A (agent-coding):
 *   - HumanEval / MBPP: exec-style — compare candidate text against the
 *     expected function shape via a structural check (must contain `def `
 *     and at least one assertion identifier present in the reference). This
 *     is a smoke-level proxy; full HumanEval pass@1 evaluation requires a
 *     code sandbox and is out of scope for the in-process harness. The
 *     proxy is named 'exec-shape' to make the limitation explicit.
 *   - SWE-bench / SWE-Gym: file-path-list byte-equality after normalize().
 *   - Synthetic: byte-equality.
 *
 * Bucket B (saas-chatbot-rag): triple-judge (judge-triple). Not invoked
 *   without provider keys — bench:mock leaves quality_pass=null and
 *   quality_method='none' for Bucket B.
 *
 * Bucket C (structured-extraction): byte-equality on the answer letter.
 *
 * Every method's choice is documented in corpora/manifest.json and the
 * METHODOLOGY.md §"Quality validation" section. quality_pass=null is the
 * honest answer when no reference is available (which is the case in mock
 * mode for everything except synthetic).
 */

import type { CorpusRow, BenchRow } from './types';
import { byteEqual } from './quality';

export interface QualityEvalResult {
  pass: boolean | null;
  method: BenchRow['quality_method'];
}

/** Pure deterministic evaluator (no provider calls). Used in both mock and
 *  real modes for byte-equality buckets. */
export function evalQuality(row: CorpusRow, candidate: string): QualityEvalResult {
  const method = row.quality_method ?? 'none';
  switch (method) {
    case 'byte-equal':
      return evalByteEqual(row, candidate);
    case 'exec':
      return evalExecShape(row, candidate);
    case 'json-shape':
      return evalJsonShape(row, candidate);
    case 'judge-triple':
      // Judge-triple requires provider calls — handled out-of-band in
      // real mode (see bench/quality.ts). Mock mode leaves null.
      return { pass: null, method: 'judge-triple' };
    case 'none':
    default:
      return { pass: null, method: 'none' };
  }
}

function evalByteEqual(row: CorpusRow, candidate: string): QualityEvalResult {
  if (row.reference == null) return { pass: null, method: 'byte-equal' };
  const ref = typeof row.reference === 'string' ? row.reference : JSON.stringify(row.reference);
  return { pass: byteEqual(ref, candidate), method: 'byte-equal' };
}

function evalJsonShape(row: CorpusRow, candidate: string): QualityEvalResult {
  if (row.reference == null) return { pass: null, method: 'json-shape' };
  try {
    const c = JSON.parse(candidate);
    const r = typeof row.reference === 'string' ? JSON.parse(row.reference) : row.reference;
    return { pass: sameShape(c, r), method: 'json-shape' };
  } catch {
    return { pass: false, method: 'json-shape' };
  }
}

function sameShape(a: unknown, b: unknown): boolean {
  if (a === null || b === null) return a === b;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return a === b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if ((a as unknown[]).length !== (b as unknown[]).length) return false;
    return (a as unknown[]).every((v, i) => sameShape(v, (b as unknown[])[i]));
  }
  const ak = Object.keys(a as object).sort();
  const bk = Object.keys(b as object).sort();
  if (ak.length !== bk.length) return false;
  return ak.every((k, i) => k === bk[i] && sameShape((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** exec-shape proxy: candidate must include `def ` and reference token. */
function evalExecShape(row: CorpusRow, candidate: string): QualityEvalResult {
  const tests = row.exec_assertions ?? [];
  if (tests.length === 0) return { pass: null, method: 'exec' };
  const hasDef = /\bdef\s+\w+/.test(candidate);
  if (!hasDef) return { pass: false, method: 'exec' };
  // Require every assertion identifier (function name) referenced in tests
  // to appear somewhere in the candidate. Crude but deterministic; the
  // limitation is documented in the module header.
  const fnNames = new Set<string>();
  for (const t of tests) {
    const m = t.match(/assert\s+(\w+)\s*\(/);
    if (m) fnNames.add(m[1]);
  }
  for (const n of fnNames) {
    if (!candidate.includes(n)) return { pass: false, method: 'exec' };
  }
  return { pass: true, method: 'exec' };
}
