/** quality.test.ts — vitest port of the original node:test cases plus
 *  per-bucket quality-eval coverage. */

import { describe, it, expect } from 'vitest';
import { normalize, byteEqual, isRegression } from './quality';
import { evalQuality } from './quality-eval';
import type { CorpusRow } from './types';

describe('normalize', () => {
  it('collapses whitespace and lowercases plain text', () => {
    expect(normalize('Hello   World\n\n')).toBe('hello world');
  });
  it('sorts JSON keys for stable comparison', () => {
    expect(normalize('{"b":2,"a":1,"c":{"e":5,"d":4}}')).toBe(
      normalize('{"a":1,"c":{"d":4,"e":5},"b":2}'),
    );
  });
  it('leaves non-JSON unchanged beyond whitespace', () => {
    expect(normalize('  Result: 42  ')).toBe('result: 42');
  });
});

describe('byteEqual', () => {
  it('matches across whitespace and case', () => {
    expect(byteEqual('  Yes  ', 'YES')).toBe(true);
  });
  it('distinguishes different content', () => {
    expect(byteEqual('A', 'B')).toBe(false);
  });
  it('matches JSON regardless of key order', () => {
    expect(byteEqual('{"x":1,"y":2}', '{"y":2,"x":1}')).toBe(true);
  });
});

describe('isRegression', () => {
  const v = (agree: boolean, judge: string) => ({ judge, agree, reason: '' });
  it('reports no regression when all agree', () => {
    expect(isRegression([v(true, 'a'), v(true, 'b'), v(true, 'c')])).toBe(false);
  });
  it('reports no regression when only 1 disagrees', () => {
    expect(isRegression([v(false, 'a'), v(true, 'b'), v(true, 'c')])).toBe(false);
  });
  it('reports regression when >=2 disagree', () => {
    expect(isRegression([v(false, 'a'), v(false, 'b'), v(true, 'c')])).toBe(true);
    expect(isRegression([v(false, 'a'), v(false, 'b'), v(false, 'c')])).toBe(true);
  });
  it('does not count errored judges as disagreeing', () => {
    const ve = (agree: boolean, judge: string, error?: string) => ({ judge, agree, reason: '', error });
    expect(isRegression([ve(false, 'a'), ve(false, 'b', 'timeout'), ve(true, 'c')])).toBe(false);
  });
});

describe('evalQuality', () => {
  it('returns null pass when no reference is available', () => {
    const row: CorpusRow = { id: 'x', bucket: 'a', source: 'synth', prompt: 'p', quality_method: 'byte-equal' };
    expect(evalQuality(row, 'anything').pass).toBeNull();
  });
  it('byte-equal: passes when normalized strings match', () => {
    const row: CorpusRow = { id: 'x', bucket: 'c', source: 'cais/mmlu', prompt: 'p', reference: 'A', quality_method: 'byte-equal' };
    expect(evalQuality(row, '  a  ').pass).toBe(true);
  });
  it('byte-equal: fails when normalized strings differ', () => {
    const row: CorpusRow = { id: 'x', bucket: 'c', source: 'cais/mmlu', prompt: 'p', reference: 'A', quality_method: 'byte-equal' };
    expect(evalQuality(row, 'B').pass).toBe(false);
  });
  it('judge-triple: leaves null in offline eval (provider-call required)', () => {
    const row: CorpusRow = { id: 'x', bucket: 'b', source: 'handauth', prompt: 'p', quality_method: 'judge-triple' };
    expect(evalQuality(row, 'anything').method).toBe('judge-triple');
    expect(evalQuality(row, 'anything').pass).toBeNull();
  });
  it('exec-shape: requires def + function name to pass', () => {
    const row: CorpusRow = {
      id: 'x', bucket: 'a', source: 'mbpp', prompt: 'p',
      quality_method: 'exec', exec_assertions: ['assert add(1,2) == 3'],
    };
    expect(evalQuality(row, 'def add(a, b): return a + b').pass).toBe(true);
    expect(evalQuality(row, 'def subtract(a, b): return a - b').pass).toBe(false);
    expect(evalQuality(row, 'no function here').pass).toBe(false);
  });
});
