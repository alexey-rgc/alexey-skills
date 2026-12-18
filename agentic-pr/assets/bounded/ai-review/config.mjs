// Everything a project adjusts in its AI review, beside the rules in instructions.md. Who may
// start a paid review is the list of names in .github/workflows/ai-review.yml: GitHub reads it
// before any of this code runs.
export default {
  // Trusted files of the default branch that hold the project's rules. Every call reads them:
  // keep them short.
  rules: ['.github/ai-review/instructions.md'],
  // Files no reviewer reads: generated code and lockfiles. The summary names them.
  machineMade: /(^|\/)(generated\/|[\w-]+\.lock$|pnpm-lock\.yaml$|package-lock\.json$)/,
  // Tests: each is reviewed beside its code, and the whole-change pass gets only their paths.
  tests: /(^|\/)tests?\/|\.(test|spec)\.[a-z]+$/,
  // The model for a pull request into the default branch, and for one into any other branch
  // (a part of a phase). A manual run can name another model listed under `prices`.
  model: { main: 'claude-opus-5-5', part: 'claude-opus-5-5' },
  // Microdollars per token. Only a model priced here can be used: the run limit depends on it.
  prices: {
    'claude-opus-5-5': { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 },
    'claude-sonnet-5-5': { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 },
  },
  // One run may spend `baseUSD` plus `perBatchUSD` for each review batch, up to `capUSD`. A
  // `review-budget:40` label on the pull request, or the `budget` input of a manual run, sets
  // another amount, never above `ceilingUSD`.
  budget: { baseUSD: 4, perBatchUSD: 1, capUSD: 25, ceilingUSD: 50 },
  // The shares of the limit the batches cannot spend: they are kept for the pass over the
  // whole change and for checking the findings.
  hold: { whole: 0.25, verify: 0.2 },
  // The credentials a run may use, in the order it tries them. `secret` is the name of a
  // secret of the `ai-review` environment and of a line in the Review step of ai-review.yml;
  // one that is not set is skipped, so set only the ones you have. Providers: `anthropic` (an
  // Anthropic API key), `claude-plan` (a Claude plan's token, made by `claude setup-token`),
  // `openrouter` (an OpenRouter key, for the same Claude models) and `openai` (an OpenAI API
  // key, also one whose account holds a ChatGPT plan's API credits; it runs `openai.model`).
  // When one fails for its own reasons (no credit, a usage or spend limit, a refused key, the
  // provider down), the next takes over and the finished work is kept.
  credentials: [
    { secret: 'ANTHROPIC_API_KEY', provider: 'anthropic' },
    { secret: 'ANTHROPIC_API_KEY_2', provider: 'anthropic' },
    { secret: 'CLAUDE_CODE_OAUTH_TOKEN', provider: 'claude-plan' },
    { secret: 'CLAUDE_CODE_OAUTH_TOKEN_2', provider: 'claude-plan' },
    { secret: 'OPENROUTER_API_KEY', provider: 'openrouter' },
    { secret: 'OPENAI_API_KEY', provider: 'openai' },
    { secret: 'OPENAI_API_KEY_2', provider: 'openai' },
  ],
  // `failover`: every run starts on the first credential that is set. `rotate`: each run starts
  // on the next one, to spread the use, and the others still back it up.
  rotation: 'failover',
  // A Claude plan. `weeklyReset` is when its weekly limit resets, in UTC, written like
  // 'Thursday 09:00'; a credential above can name its own. In the `firstHours` before it that
  // plan is used first, so that what is left of the week is not lost. Left empty, the order
  // above holds. Plan usage is not billed, but it counts towards the run's limit at the prices
  // above. `conversationUSD` is the most one conversation may use there, and `concurrent` how
  // many run at once.
  plan: { weeklyReset: '', firstHours: 48, conversationUSD: 2, concurrent: 4 },
  // The name of each priced Claude model at OpenRouter.
  openrouter: {
    models: { 'claude-opus-5-5': 'anthropic/claude-opus-5.5', 'claude-sonnet-5-5': 'anthropic/claude-sonnet-5.5' },
  },
  // The model an OpenAI key runs, for the default branch and for any other, and its prices in
  // microdollars per token. A request above `long.above` input tokens is charged the `long`
  // rates as a whole.
  openai: {
    model: { main: 'gpt-6.2-sol', part: 'gpt-6.2-sol' },
    prices: {
      'gpt-6.2-sol': {
        input: 2,
        cacheWrite: 2.5,
        cacheRead: 0.1,
        output: 10,
        long: { above: 272_000, input: 4, cacheWrite: 5, cacheRead: 0.2, output: 15 },
      },
      'gpt-6.3-astra': {
        input: 8,
        cacheWrite: 10,
        cacheRead: 0.4,
        output: 40,
        long: { above: 272_000, input: 16, cacheWrite: 20, cacheRead: 0.8, output: 60 },
      },
    },
  },
  // Reviewed first, in this order, then the other code, then the tests. When the limit stops a
  // review, what is left unreviewed is what comes last here.
  riskFirst: [
    /(^|\/)migrations\//,
    /^\.github\/|^scripts\//,
    /(^|\/)schemas?\//,
    /(^|\/)config\//,
    /^(apps|packages|services|src|lib)\//,
  ],
}
