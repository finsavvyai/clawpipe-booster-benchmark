# Status — 30-day validation benchmark readiness

**As of 2026-08-10. No real-mode result exists.**

The no-spend rehearsal now produces the same decision-report shape as a paid
run while refusing to bind the decision rule. Runner and summarizer share
BenchRow schema 1.1.0; provider HTTP failures, incomplete baseline pairs,
missing skipped-output quality, mock rows, and unknown Booster rules block a
real decision. Fewer than 1,000 Bucket A prompts also blocks a binding result,
so a low-spend canary cannot masquerade as evidence. Raw provider/local responses remain in memory and are not
serialized. Retail prices were re-verified against official provider pages,
DeepSeek advanced to V4 Flash, output is capped at 1,024 tokens, and the
runtime spend cap is enforced between requests.

The repository now installs public `clawpipe-ai@3.7.0` instead of requiring a
sibling checkout. The product SDK review branch adds `tryResolveWithRule`;
until that API is released and this lockfile is refreshed, real skipped rows
remain unattributed and the decision report correctly fails.

The next SDK version is prepared as `clawpipe-ai@3.8.0`. Candidate tarballs can
be tested with `scripts/verify-sdk-candidate.sh` in an isolated checkout before
publication. Passing that check proves candidate compatibility, not public
availability; `package.json` and the lockfile remain on `3.7.0` until the exact
registry artifact is clean-room verified.

Candidate compatibility evidence on 2026-08-10: npm shasum
`1f589d333c1701a3239b315586999275503ac9af`, SHA-256
`d0372a9792e3cd353cbc23222ed2b2fbce7e2e07241bb73b471383163643a9e4`,
54/54 benchmark tests passed, TypeScript clean, static preflight passed, and
rule attribution available from the installed tarball. No registry publish or
provider request occurred.

Current verification: 5 Vitest files / 54 tests, TypeScript clean, 300-row
mock rehearsal complete with `decisionReady=false` and only the expected
mock-evidence blocker, and PushCI defined for
install, tests, lint, readiness, mock rehearsal, and production audit.

## Remaining paid-run inputs

- operator-approved provider and Cloudflare gateway credentials;
- explicit spend approval and `BENCH_SPEND_CAP_USD`;
- published SDK rule-attribution version;
- corpus top-up or explicit acceptance of the reported sample limitations;
- real runs on three distinct days, with no selective run removal.

## Historical Track A checkpoint

**As of 2026-05-30 (Track A combined-plan alignment commit).**

## Where we are

The original 14-day kill-or-commit window (2026-05-02 to 2026-05-16)
ran out without real-mode runs because provider keys were not in `.env`
on the assigned days. The 2026-05-30 update is the **plan §27 Track A**
deliverable: bring the harness up to the standard required by the
combined product plan (plan §13 / §27 / §29) so the next real-mode run
can produce decision-quality numbers as soon as keys land.

This update did NOT execute any real-mode run. No provider HTTP calls
were made in this session. The deliverables below are harness, doc,
and test work only.

## Acceptance against plan §27 / §29

| Plan-alignment item | Status | Evidence |
|---|---|---|
| 4 baselines named per plan §13 | Shipped | `baselines/index.ts` `BASELINES`, `bench/types.ts` `BASELINE_LETTERS` |
| Bucket A — agent/coding corpus | Inherited from v1.0 | `corpora/manifest.json` Bucket A: 3,478 / 5,000 target |
| Bucket B — chatbot+RAG corpus | Partial | 120 hand-authored prompts at `corpora/b/handauthored-chatbot.jsonl` (`scripts/build-chatbot-b.ts`). LMSYS-Chat-1M still blocked on HF terms. |
| Bucket C — structured-extraction corpus | Inherited from v1.0 | MMLU 2,500; Banking77 still HF-rate-limited |
| Runner emits JSONL with self-describing rows | Shipped | `bench/runner.ts` writes `BenchRow` rows defined in `bench/types.ts` |
| Wilson 95% CI math + tests | Shipped | `bench/stats.ts`, `bench/stats.test.ts` (15 tests inc. n=0, n=1, k=99/100, published reference n=100 k=50) |
| Per-bucket quality eval | Shipped | `bench/quality-eval.ts` (byte-equal / json-shape / exec-shape proxy / judge-triple delegated to `bench/quality.ts`) |
| Mock-mode runner (< 30s, no keys) | Shipped | `npm run bench:mock` -> `scripts/run-mock.sh` -> `bench/runner.ts --mock`. Last measured wall-clock: <1s for 300 rows. |
| Real-mode runner with env check | Shipped | `npm run bench:real` -> `scripts/run-real.sh`. Aborts with explicit message when any of `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY` is missing. |
| Vitest suite | Shipped | `vitest.config.ts`; 4 test files, 45 tests. `npx vitest run` exit code 0. |
| ≤200 lines per source file | Shipped | Max source size 163 lines (`baselines/clawpipe-full.ts`). |
| README updated | Shipped | `README.md` reflects mock + real flow, plan-§13 baseline names, output schema reference. |
| METHODOLOGY.md v1.1 | Shipped | Diff'd from v1.0; lock date preserved. |
| DECISION-RULE.md reaffirmed | Shipped | 2026-05-30 reaffirmation; thresholds unchanged. |

## Known gaps still open

| Gap | Why it matters | Closes when |
|---|---|---|
| Bucket A below target N (3,478 / 5,000) | Wider CIs on the decision-relevant Bucket A delta | additional pulls land (synth share already capped at 43%) |
| Bucket B preliminary (120 / 5,000) | Cannot publish a defensible Bucket B CI yet | LMSYS-Chat-1M terms accepted + `HF_TOKEN` set; `npm run pull:corpora` includes `pull-lmsys.ts` |
| Bucket C below target (2,500 / 5,000) | Wider CI on Bucket C delta | Banking77 pull retry + document-parsing source decision |
| Booster rule id not exposed | Cannot attribute skips to specific rules (J1 in plan §12) | SDK adds `Booster.tryResolveWithRule()` API. Tracked in clawpipe SDK backlog. |
| `exec` quality is a structural proxy | Bucket A code-pass@1 is approximated, not actually executed | Code sandbox harness (out of scope for this benchmark repo). |
| Real-mode run never executed in this session | Cannot publish decision today | Provider keys + spend approval; estimated 6 hours wall-clock per plan §13 publishing rule |

## Today's evidence (this session, 2026-05-30)

Commands executed in this session and what they produced:

- `npx vitest run` -> 4 files, 45 tests, all pass. Exit code 0.
  Test files: `bench/quality.test.ts`, `bench/stats.test.ts`,
  `bench/runner.test.ts`, `baselines/baselines.test.ts`.
- `npx tsc --noEmit` -> clean (no diagnostics).
- `bash scripts/run-mock.sh` -> wrote
  `results/mock/mock-2026-05-30.jsonl` (300 rows, 0 errors, every row
  `mock: true`). Bucket A `clawpipe-full` skipped 3/25; Buckets B and C
  skipped 0/25 (matches RULE-COVERAGE.md prediction).
- `find . -name '*.ts' -not -path './node_modules/*' -exec wc -l {} +`
  -> max source file 163 lines (`baselines/clawpipe-full.ts`).
- Booster rule count: 246 (probed against
  `clawpipe-ai` `file:../clawpipe/sdk` local dep at the SDK build
  shipped in `dist/`). Probe asserted in
  `baselines/baselines.test.ts > "SDK exposes >100 default rules"`.

## What this enables

When provider keys land in `.env`:

1. `npm run pull:corpora` — top up missing corpora (uncovered today).
2. `bash scripts/run-real.sh` — full 4-baseline × 3-bucket × 3-day
   run (~$80, ~6 hours per the cost cap section of METHODOLOGY.md).
3. `npm run summarize` — fold the JSONL into
   `results/summary.md` with per-bucket × per-baseline Wilson CIs and
   the `clawpipe-full vs provider-cache` delta on Bucket A that the
   DECISION-RULE.md gate is evaluated against.

## Public-comment window

Methodology v1.0 was open for comment 2026-05-04 to 2026-05-18. v1.1
changes are additive (plan-name aliases, BenchRow schema, mock-mode
plumbing); no quality bar lowered. v1.1 opens a fresh 14-day comment
window at the GitHub issues for this repo if substantive
reviewer pushback emerges.
