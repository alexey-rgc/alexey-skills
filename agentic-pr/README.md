# agentic-pr

A skill that sets up Claude reviews of pull requests in GitHub Actions: it reads the
repository, writes the workflow and its policy without committing them, then tells its
maintainer how to connect Claude and roll the review out. It also looks into a review that
failed, is slow or posts noise.

Install it by copying or linking this whole folder, assets included:

- Claude Code: `~/.claude/skills/agentic-pr/`, then run `/agentic-pr` in the repository.
- Codex: `~/.agents/skills/agentic-pr/`, then ask for `$agentic-pr`.

A link keeps both agents on one copy: `ln -s "$PWD" ~/.claude/skills/agentic-pr` and
`ln -s "$PWD" ~/.agents/skills/agentic-pr`, run from this folder.

GitHub runs the workflow the skill writes on its own; it needs neither installation.

## Choose how reviews are paid for

`/agentic-pr` asks this first, then installs the matching reviewer and gives you the steps.

| Credential | Spends | Reviewer |
| --- | --- | --- |
| Anthropic API key | Purchased credits, or the monthly API credits of a Max or Ultra plan | [Bounded API](references/bounded.md#anthropic-api-key) |
| Claude plan token (`claude setup-token`) | The plan's usage limits, shared with your own Claude use | [Claude Code](references/setup.md#2-connect-claude) alone, [Bounded API](references/bounded.md#claude-plan-token) beside other credentials |
| OpenAI API key | Purchased credits, or the monthly API credits of a ChatGPT Pro or Business plan. Reviews run on GPT | [Bounded API](references/bounded.md#openai-api-key) |
| OpenRouter key | OpenRouter credits, for the same Claude models | [Bounded API](references/bounded.md#openrouter-key) |

The bounded API reviewer takes [several at once](references/bounded.md#several-credentials),
two keys of one kind included. Each backs up the others when one runs out of credit or hits a
limit, and the work already done is kept. With failover the first is used until it fails; with
rotation each review starts on the next one. Anthropic does not let a plan's monthly API credit
pay for the Claude Code reviewer.

## The two reviewers

The [bounded API reviewer](references/bounded.md) reviews in parallel batches, the riskiest
files first, checks each finding against the whole repository before posting it, and after a
push reviews only what changed. Its limit follows the size of the change, $5 to $25 a run, and a
review that stops at it continues from saved work. Only the people named in its workflow start a
paid review; everyone else opens drafts. The [Claude Code reviewer](references/setup.md)
supports OAuth and the optional RGC checker, with a $12 budget per run. Both post a short PR
summary and at most ten major and blocker comments, and a push starts a new run.
[Running the review](references/running.md) covers drafts, reruns, failed reviews and updates.
