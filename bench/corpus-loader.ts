/** corpus-loader.ts — read a bucket from corpora/ into CorpusRow[].
 *
 * Reads `corpora/manifest.json` for the file list per bucket, then loads
 * each .jsonl in deterministic order so the same seed produces the same
 * sample across reproductions. Stable sort by id ensures `--limit N` picks
 * the same prefix every run.
 */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { CorpusRow, BucketKey, BenchRow } from './types';

interface ManifestFile { path: string; source: string; license: string; n: number }
interface ManifestBucket { label: string; files: ManifestFile[]; quality_method?: string }
interface Manifest { schema_version: string; buckets: Record<BucketKey, ManifestBucket> }

const ROOT = join(import.meta.dirname, '..');

let cached: Manifest | null = null;

export function loadManifest(): Manifest {
  if (cached) return cached;
  const path = join(ROOT, 'corpora', 'manifest.json');
  cached = JSON.parse(readFileSync(path, 'utf8')) as Manifest;
  return cached;
}

function methodForBucket(bucket: BucketKey): BenchRow['quality_method'] {
  switch (bucket) {
    case 'a':
      return 'byte-equal';
    case 'b':
      return 'judge-triple';
    case 'c':
      return 'byte-equal';
    default:
      return 'none';
  }
}

export function loadBucket(bucket: BucketKey, limit?: number): CorpusRow[] {
  const m = loadManifest();
  const files = m.buckets[bucket]?.files ?? [];
  const out: CorpusRow[] = [];
  for (const f of files) {
    const abs = join(ROOT, f.path);
    if (!existsSync(abs)) continue;
    const lines = readFileSync(abs, 'utf8').split('\n').filter(Boolean);
    for (const line of lines) {
      try {
        const obj = JSON.parse(line) as Partial<CorpusRow> & {
          expected_kind?: string;
          expected?: unknown;
          tests?: string[];
        };
        if (!obj.id || typeof obj.prompt !== 'string') continue;
        out.push({
          id: obj.id,
          bucket,
          source: obj.source ?? f.source,
          prompt: obj.prompt,
          reference: obj.reference ?? obj.expected,
          quality_method: obj.quality_method ?? methodForBucket(bucket),
          exec_assertions: obj.exec_assertions ?? obj.tests,
        });
      } catch {
        // skip malformed
      }
    }
  }
  // Deterministic order: lexicographic by id.
  out.sort((a, b) => a.id.localeCompare(b.id));
  if (typeof limit !== 'number' || limit >= out.length) return out;
  // Stride-sample so a small `limit` covers every source in the bucket
  // rather than only the lexicographically-first one. Important for mock
  // runs where we want every bucket-source pairing represented.
  const stride = Math.max(1, Math.floor(out.length / limit));
  const sampled: CorpusRow[] = [];
  for (let i = 0; sampled.length < limit && i < out.length; i += stride) {
    sampled.push(out[i]);
  }
  return sampled;
}
