# Retail pricing snapshot

**Verified:** 2026-08-09. **Scope:** standard synchronous text inference,
USD per one million tokens. Re-check every source immediately before a paid
run; provider pricing and model availability can change without a benchmark
release.

| Model | Input | Cached input | Output | Official source |
|---|---:|---:|---:|---|
| GPT-5 | $1.25 | $0.125 | $10.00 | [OpenAI model page](https://developers.openai.com/api/docs/models/gpt-5) |
| GPT-5 mini | $0.25 | $0.025 | $2.00 | [OpenAI model page](https://developers.openai.com/api/docs/models/gpt-5-mini) |
| Claude Opus 4.7 | $5.00 | $0.50 | $25.00 | [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| Claude Sonnet 4.6 | $3.00 | $0.30 | $15.00 | [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| Claude Haiku 4.5 | $1.00 | $0.10 | $5.00 | [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| Gemini 2.5 Pro | $1.25 | $0.125 | $10.00 | [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) |
| Gemini 2.5 Flash | $0.30 | $0.03 | $2.50 | [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) |
| DeepSeek V4 Flash | $0.14 | $0.0028 | $0.28 | [DeepSeek pricing](https://api-docs.deepseek.com/quick_start/pricing/) |

The May harness used stale GPT-5/Opus rates and the retired `deepseek-v3`
identifier. Methodology v1.2 corrects those inputs before any real result
exists; the locked Bucket A decision thresholds are unchanged.
