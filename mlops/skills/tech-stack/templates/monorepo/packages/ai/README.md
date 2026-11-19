# packages/ai

Hosted model calls, and the only place a hosted model is called from. TypeScript at the root:
the Vercel AI SDK through OpenRouter. Python in `python/`: a thin client over OpenRouter's HTTP
API. Both have the same switch, cap and log, and both count what they spend in the same table.

A stand-in provider lives here too. A setting chooses it, it answers in every deployed preview,
and it refuses to start in staging and in production.
