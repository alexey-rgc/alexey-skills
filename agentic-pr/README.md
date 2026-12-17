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

| | Claude plan (OAuth) | Ultra's API credit |
| --- | --- | --- |
| Spends | The plan's regular usage limits, shared with your own Claude use | The $200 of API credits Ultra includes each month |
| Connect with | `claude setup-token`, saved as the secret `CLAUDE_CODE_OAUTH_TOKEN` | The credit linked to a Console organization, and an API key from it saved as `ANTHROPIC_API_KEY` |
| Reviewer installed | [Claude Code](references/setup.md#2-connect-claude) | [Bounded API](references/bounded.md#pay-with-ultras-monthly-credit) |
| When it runs out | Reviews fail until the limit resets | Reviews stop until the next billing cycle, unless you buy credits |

Tell `/agentic-pr` which one you want, and it installs the matching reviewer and gives you the
steps. The two do not mix: Anthropic does not let the credit pay for the Claude Code reviewer.

## The two reviewers

The [bounded API reviewer](references/bounded.md) reviews in parallel batches, checks each finding
against the whole repository before posting it, and after a push reviews only what changed.
The [Claude Code reviewer](references/setup.md) supports OAuth and the optional RGC
checker. Both post a short PR summary and at most ten major and blocker comments. The $12
budget applies to each run, including a new run after a push. [Running the review](references/running.md)
covers drafts, reruns, failed reviews and updates.
