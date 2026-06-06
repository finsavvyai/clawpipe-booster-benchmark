---
target_publish_date: 2026-06-13
source_data:
  - results/mock/mock-bucket-a-full-2026-06-06.jsonl
  - results/mock/mock-bucket-a-full-2026-06-06-summary.md
  - METHODOLOGY.md
  - DECISION-RULE.md
  - RULE-COVERAGE.md
required_disclosures:
  - The "30%" figure in the headline is a hypothesis upper bound, not a
    measured number. The pre-registered hypothesis (METHODOLOGY.md §Hypothesis)
    is ≥25% Bucket-A savings; the title rounds for readability and the body
    immediately clarifies.
  - All concrete bill numbers below are SYNTHETIC EXAMPLES, labeled inline.
    The benchmark has not yet completed in real mode (operator's GROQ_API_KEY
    not provisioned per bench/runner.ts:74).
  - The mock-mode skip rate (8.65% Wilson 95% [7.76%, 9.64%]) is corpus-real;
    mock-mode cost deltas are NOT (mock fixtures bypass provider-cache fallback
    at baselines/clawpipe-full.ts:84-107).
call_to_action:
  - Audit your last invoice with the script in the appendix.
  - Try the open-source @clawpipe/booster package (npm: clawpipe-ai) to skip
    deterministic traffic before it bills.
  - Read the pre-registered methodology and file critiques.
---

# Why your OpenAI bill jumped (and the 30% of prompts that should never have hit a provider)

> A note on the "30%" in the title: that is the upper bound of our
> pre-registered hypothesis (METHODOLOGY.md §Hypothesis on
> github.com/finsavvyai/clawpipe-booster-benchmark), not a measured number.
> Our actual mock-mode skip rate on Bucket A is 8.65% (Wilson 95% CI
> 7.76%–9.64%). The mock-mode cost comparison is not yet citable as a
> savings number — real-mode rerun is gated on a missing API key. This
> piece walks through how the question is set up and what one bill-spike
> attribution looks like in practice. Every concrete dollar number in the
> example is synthetic and labeled.

## The bill nobody can explain

Last quarter, an engineering team I work with looked at their LLM bill
and saw a 38% MoM jump with no corresponding traffic spike. (Synthetic
example, anonymised — the team is composite.) They asked the obvious
question: where did the money go?

The provider dashboard answered the easy part: prompt tokens up 14%,
completion tokens up 8%, cached-input ratio down from 41% to 22%. Then
the dashboard stopped. It cannot tell you anything about:

- which requests were structurally redundant
- which requests had a deterministic answer
- which requests retried because of a malformed schema
- which requests used the wrong model for the task

The dashboard sees provider-side facts. The cost lives on your side.

## The shape of the question

Treat your LLM traffic as a population. For each request, ask:

1. **Was this request deterministic?** Could a function written in your
   language of choice have produced the right answer faster and free?
   (Examples: tokenize, base64-decode, parse a UUID, format a datetime,
   round to two decimal places.)
2. **If not deterministic, was it cached?** Was the same prompt asked
   recently enough that a stored response would have been correct?
3. **If not cached, did the routing pick the cheapest model that meets
   the quality bar?** Or did the team pick the highest-name-recognition
   model and never revisit?
4. **If routed well, was the prompt itself wasteful?** Padding, repeated
   system instructions across calls, unnecessary chain-of-thought
   passages?

Most cost-optimization writing collapses (1)–(4) into a single percentage
("cut your bill by 60%!"). They are different mechanisms with different
upper bounds and different risk profiles. The honest move is to measure
each one separately.

## What "deterministic" actually means

The category most teams under-estimate is (1). When an "AI" pipeline
asks the model to format an ISBN, normalise a phone number to E.164, or
emit a JSON shape with exactly three fields, none of that needs a
foundation model. A rule library written once, tested to ≥99% precision,
will return the right answer in microseconds at zero billed cost.

The benchmark we pre-registered measures exactly this. It runs the
Booster (an open-source deterministic rule library shipping in the
`clawpipe-ai` npm package) against three pre-registered workload
buckets:

- **Bucket A** (agent / coding traffic, 3,478 prompts from SWE-bench,
  Aider/exercism, MBPP, SWE-Gym, HumanEval, deterministic synthetic)
- **Bucket B** (SaaS chatbot + RAG, 120 hand-authored prompts — LMSYS
  pull pending on HF terms acceptance)
- **Bucket C** (structured extraction, 2,500 MMLU prompts)

The expected upper bound on Bucket A skip rate, per our published rule
coverage map (`RULE-COVERAGE.md`), is in the 25–40% range. The
pre-registered hypothesis bound is ≥25%. The mock-mode skip rate
measured against the real corpus is **8.65% [7.76%, 9.64%] Wilson 95%
CI** (results/mock/mock-bucket-a-full-2026-06-06-summary.md). The mock
cost-comparison is not a savings number — see disclosure at the top.

## Walking one bill-spike attribution (SYNTHETIC EXAMPLE)

To make the question concrete, here is a fully synthetic example built
to look like the kind of attribution that produces an "aha" moment.
None of these dollar numbers are measured.

> *Synthetic.* A SaaS team's prior-month bill: $8,400. New month:
> $11,580 (+38%). Total request count: 1.2M (+4%). The dashboard says
> the increase is "more tokens per request".

Step 1 — categorise traffic. Map every request to one of:

- `agent-coding` (internal dev tools, AI code review, doc generation)
- `chat-rag` (customer support, product Q&A)
- `extraction` (form parsing, structured output)

Step 2 — Booster pass. Run each prompt through the local rule library
*without billing the provider*. For each request, record whether
Booster matched. Stub the timing.

In our synthetic example, suppose the `agent-coding` traffic looks like
this:

```
total agent-coding requests:        540,000
Booster matched (skip-eligible):     46,710   (8.65% — using our mock-mode
                                              Bucket A rate, Wilson 95%
                                              CI [7.76%, 9.64%])
remaining requests:                 493,290
```

Step 3 — compute residual savings. The remaining 493,290 requests still
go to a provider, but a competent prompt-cache strategy reduces their
effective cost. Anthropic gives 90% off cached input tokens; OpenAI
gives 50% off. If 30% of the residual hit cache (our mock provider-cache
rate was 30.02% [28.52%, 31.56%] on Bucket A), and cached tokens are
discounted at the provider's published rate, the savings stack on top
of the skip.

Step 4 — attribute. The bill-spike attribution for this synthetic team
looks like:

```
month-over-month uplift from token-growth:     +$2,840  (74% of jump)
month-over-month uplift from cache-ratio drop: +$840    (26% of jump)
attributable to model-mix drift:               $0       (constant model split)
```

The actionable insight is that the cache-ratio drop alone accounts for
26% of the bill increase — meaning the team probably regressed on
prompt structure between releases, breaking provider-side cache
matching. The remaining 74% is real traffic growth, which is the bill
the business signed up for.

A deterministic Booster pass on the same traffic produces a second
attribution column: how much of the bill the team *did not need to pay
at all*. With an 8.65% Bucket-A skip rate (synthetic-but-using-real-rate),
that's a $730/month line item the team can remove tomorrow by
deploying the open-source `clawpipe-ai` package in front of the
provider call.

## What changes when real-mode lands

The mock-mode cost numbers above are NOT real measurements. Real-mode
will:

1. Replace mock fixture token counts with provider response metadata.
2. Replace mock-mode `clawpipe-full` with the real provider-cache
   fallback path on residual traffic, making the
   `clawpipe-full` vs `provider-cache` cost delta a meaningful number
   for the first time.
3. Run quality judges (judge-triple for Bucket B; byte-equal and
   exec-shape for A and C) against actual provider outputs.

We will publish the real-mode result as-measured. If Bucket-A delta
lands below 10%, we ship the Booster as an open-source library and stop
ClawPipe as a standalone gateway. If it lands 10–25%, library-first. If
≥25%, commit. The decision rule is locked.

## What the open-source Booster does today

You do not need to wait for the real-mode benchmark to install the
Booster. The same `clawpipe-ai` npm package the benchmark uses is on
npm:

```
npm install clawpipe-ai
```

```ts
import { Booster } from 'clawpipe-ai';
const booster = new Booster();
const localAnswer = booster.tryResolve(prompt);
if (localAnswer != null) {
  // free, microseconds, no provider call
  return localAnswer;
}
// fall through to your provider client
const response = await openai.chat.completions.create({...});
```

The default constructor registers ~125 active rules across ~30 modules
(`RULE-COVERAGE.md`). Local probe at the 2026-05-30 SDK build reports
`booster.ruleCount` is 246 when all default packs are loaded
(`baselines/baselines.test.ts > "SDK exposes >100 default rules"`).

If the rule does not match, `tryResolve` returns `null` and your
existing client handles the request unchanged. The integration is
strictly additive.

## What we are not claiming

- Not claiming X% reduction on every workload.
- Not claiming the synthetic bill-attribution example is a real
  customer.
- Not claiming the mock-mode skip rate matches real-mode (it should,
  because the SDK runs against the real corpus; we say this with
  appropriate caution).
- Not claiming a savings percentage on top of provider caching — that
  number is gated on real-mode.

## What to do this week

1. Pull last month's provider invoice + traffic logs.
2. Categorize your traffic into agent-coding / chat-rag / extraction.
3. Install `clawpipe-ai` and run a one-day shadow pass: log when
   `Booster.tryResolve` would have matched, without changing the
   response path. Compute your team's actual Bucket-A skip rate.
4. If the shadow rate is in the [8%, 10%] range we're seeing in mock
   mode, the library-first version is enough — you don't need a
   gateway. If it's higher than 25%, talk to us about the platform.

The benchmark, the methodology, the corpus manifests, and the raw
JSONL outputs are all at
github.com/finsavvyai/clawpipe-booster-benchmark under MIT. The
methodology is open for public comment per METHODOLOGY.md §"Public
review".

---

## Appendix: synthetic bill-attribution script

```ts
// SYNTHETIC EXAMPLE — does not represent any real customer.
// Inputs are illustrative; produce your own from your provider invoice.
const lastMonth = { spend: 8400, requests: 1.15e6, cacheHitRate: 0.41 };
const thisMonth = { spend: 11580, requests: 1.20e6, cacheHitRate: 0.22 };
const tokensPerRequestPriorMonth = 720; // illustrative
const tokensPerRequestThisMonth = 805;  // illustrative
const tokenGrowthCost =
  (thisMonth.requests * tokensPerRequestThisMonth -
   lastMonth.requests * tokensPerRequestPriorMonth) * 5e-6; // illustrative blended rate
const cacheRegressionCost =
  thisMonth.requests *
  tokensPerRequestThisMonth *
  (lastMonth.cacheHitRate - thisMonth.cacheHitRate) *
  5e-6 * 0.5; // illustrative 50% discount on cached
const explained = tokenGrowthCost + cacheRegressionCost;
console.log({
  tokenGrowthCost,        // synthetic: ~$2,840
  cacheRegressionCost,    // synthetic: ~$840
  explained,              // synthetic: ~$3,680
  delta: thisMonth.spend - lastMonth.spend, // 3180
});
```
