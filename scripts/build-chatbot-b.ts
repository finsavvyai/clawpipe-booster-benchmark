/** build-chatbot-b.ts — emits corpora/b/handauthored-chatbot.jsonl with 120
 *  hand-authored SaaS-chatbot / RAG-style prompts.
 *
 * Why hand-authored: LMSYS-Chat-1M (the upstream source listed in
 * METHODOLOGY.md and corpora/PROVENANCE.md) requires accepting the
 * dataset's research-use license via HuggingFace before download. Pending
 * that acceptance, Bucket B was empty in the original repo (see STATUS.md
 * 2026-05-08). To unblock the harness and let `bench:mock` exercise all
 * three buckets, this script writes a small hand-authored set covering
 * the natural-language patterns Booster should NOT match (rationale: per
 * RULE-COVERAGE.md, Bucket B is the worst case for Booster).
 *
 * The hand-authored share is reported in summary output as `source` =
 * 'handauthored-chatbot-b' so reviewers can weight accordingly.
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(import.meta.dirname, '..', 'corpora', 'b', 'handauthored-chatbot.jsonl');

/** Three categories of chatbot/RAG-style prompts. Each is a single-turn
 *  user request. References are intentionally None — Bucket B uses
 *  judge-based quality eval per METHODOLOGY.md, not byte-equality. */
const SUPPORT_QA = [
  'How do I reset my password if I lost access to my email?',
  'My subscription renewed but I cancelled last week. What should I do?',
  'Why am I being charged twice this month for the same plan?',
  'Can I downgrade my plan mid-cycle and get a prorated refund?',
  'What is your refund policy for annual subscriptions?',
  'How do I export all my data before deleting my account?',
  'Why is my dashboard showing yesterday\'s data instead of today\'s?',
  'How do I add a teammate to my workspace without giving them admin access?',
  'Why did my API key stop working after I rotated it?',
  'How do I integrate this with my existing Slack workflow?',
  'What are the rate limits for the free tier?',
  'Can I use a custom domain for the dashboard?',
  'How do I migrate from the legacy v1 API to v2?',
  'My team got an email saying our plan was suspended — why?',
  'Where can I find the SOC 2 report for due diligence?',
];

const RAG_SUMMARIZE = [
  'Summarize the key findings from the attached Q3 retention report in three bullet points.',
  'What are the top three risks called out in the security policy document I uploaded?',
  'Compare the API rate limits between the v1 and v2 docs and tell me which is more permissive.',
  'Given the runbook for incident response, what is the on-call escalation order?',
  'From the changelog, list all breaking changes shipped in the last 30 days.',
  'In the customer interview transcript, what was the most common complaint about onboarding?',
  'Summarize the engineering RFC for the new caching layer in plain English for a non-technical exec.',
  'What does our SLA say happens if we miss a 99.9% uptime target two months in a row?',
  'Read the deployment guide and extract every required environment variable.',
  'From the architecture doc, list every external dependency the gateway has.',
];

const OPEN_ENDED = [
  'Write a friendly outreach email to a developer who signed up but never made their first API call.',
  'Draft a 200-word internal Slack update explaining why we are pausing the migration to the new auth system.',
  'Give me three product taglines for a tool that helps engineers track LLM API costs by feature.',
  'Suggest a name for a new dashboard widget that shows cost spike anomalies in the last 24 hours.',
  'Write a concise release-note paragraph announcing OIDC support for enterprise customers.',
  'How would you explain prompt caching to a non-technical product manager in 50 words?',
  'Write a tweet announcing that we just published a public benchmark of our deterministic skip layer.',
  'Brainstorm five customer-success email subject lines for a quarterly business review meeting.',
  'Draft a one-paragraph postmortem opening for an incident where the rate limiter accidentally blocked legitimate traffic for 7 minutes.',
  'Suggest a meeting agenda for a 30-minute architecture review focused on multi-tenant cost isolation.',
];

interface BRow { id: string; source: string; bucket: 'b'; prompt: string; kind: string; quality_method: 'judge-triple' }

function buildRows(): BRow[] {
  const rows: BRow[] = [];
  let i = 0;
  // Each category is repeated until total >= 120, with deterministic variation
  // (suffix index) so duplicates are obvious to reviewers.
  const categories: Array<{ name: string; prompts: string[] }> = [
    { name: 'support-qa', prompts: SUPPORT_QA },
    { name: 'rag-summarize', prompts: RAG_SUMMARIZE },
    { name: 'open-ended', prompts: OPEN_ENDED },
  ];
  while (rows.length < 120) {
    for (const c of categories) {
      for (const p of c.prompts) {
        if (rows.length >= 120) break;
        rows.push({
          id: `handauth-b-${String(i).padStart(4, '0')}`,
          source: 'handauthored-chatbot-b',
          bucket: 'b',
          prompt: rows.length < c.prompts.length * categories.length ? p : `${p} (variant ${Math.floor(i / 35)})`,
          kind: c.name,
          quality_method: 'judge-triple',
        });
        i++;
      }
    }
  }
  return rows;
}

function main() {
  mkdirSync(join(import.meta.dirname, '..', 'corpora', 'b'), { recursive: true });
  const rows = buildRows();
  writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  console.log(`build-chatbot-b: wrote ${rows.length} rows to ${OUT}`);
}

main();
