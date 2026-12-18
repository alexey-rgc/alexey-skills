# Set up agentic-pr

## 1. Decide who can run it

Use the example only in a trusted internal repository where every person who can push workflow changes is trusted with the credentials. A PR can change its own workflow. Author filters, tool approvals and prompt text alone cannot protect secrets. Restrict write access, review workflow and policy changes with CODEOWNERS, and consider a protected GitHub environment with required reviewers and an environment-scoped secret (add `environment: pr-review` to the job). Do not expose the job to untrusted contributors or switch it to `pull_request_target` to get secrets. [GitHub security guidance](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions)

The review runs only on pull request events: a team that merges locally and pushes gets no review at all. On GitHub's free plan a private repository has none of the protections above, so the review only advises. The job reviews a person's pull request from a branch of the repository, which only someone with write access can create. It does not filter on `author_association`: GitHub's answer depends on who reads it, and a member with write access through a team and a private organisation membership was refused.

The example skips drafts, forks and bots. It cancels an older run on the same PR. Each eligible push can incur another charge. The job runs alongside any tests with no dependency on them. It never approves a PR. Keep it advisory during rollout. A red job only prevents merging when a repository rule enforces it. Never require RGC compliance as a merge check. Separate it before considering a required code review gate and account for skipped events.

## 2. Connect Claude

Send repository content to Anthropic only with approval. The workflow carries both credential inputs, so set only one secret. Both recipes need the GitHub CLI signed in (`gh auth status`). Give the maintainer the recipe with the real `OWNER/REPO`.

**A. OAuth token from a Claude subscription.** Needs a Pro, Max, Ultra, Team or Enterprise plan. Reviews spend the plan's regular usage limits, the same ones its owner's own Claude and Claude Code use, so heavy review days leave less for both. No API bill, and no API credits used.

1. Run `claude setup-token`, sign in in the browser with the account that should pay and copy the token it prints. It lasts a year; note when to renew it.
2. Run `gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo OWNER/REPO` and paste the token at the hidden prompt.
3. Run `gh secret list --repo OWNER/REPO` and check that `CLAUDE_CODE_OAUTH_TOKEN` is listed and `ANTHROPIC_API_KEY` is not.

The token belongs to the person who made it. For one secret shared across repositories Anthropic recommends an API key instead.

**B. API key, billed in the Claude Console.** Separate from any chat subscription; suits a team account. This reviewer spends purchased API credits only: Ultra's $200 a month does not cover runs of Anthropic's GitHub Action ([API credits](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans)). To use that credit, install the [bounded API reviewer](bounded.md#anthropic-api-key) instead.

1. Open https://platform.claude.com/settings/keys, pick the billed workspace, create a key for this repository only and set a monthly spend limit.
2. Run `gh secret set ANTHROPIC_API_KEY --repo OWNER/REPO` and paste the key at the hidden prompt.
3. Run `gh secret list --repo OWNER/REPO` and check that `ANTHROPIC_API_KEY` is listed and `CLAUDE_CODE_OAUTH_TOKEN` is not.

Never put a key or token in chat, a shell argument, a file or a log. The dollar cap works with either, because Claude Code prices a run at API rates. With a protected environment, set the secret there instead: `gh secret set NAME --env pr-review --repo OWNER/REPO`, and delete any repository secret of the same name, which every workflow on every branch can read. The environment restricts nothing until its deployment branches are limited to the default branch, and GitHub creates a missing environment without rules the first time a job names it.

Actions must be on in **Settings → Actions → General** and, under an organisation policy, the pinned checkout, setup-node and Anthropic actions allowed. The job uses the automatic `github.token` with `contents: read` and `pull-requests: write`; comments appear as `github-actions[bot]`. No personal GitHub token, Claude GitHub App or permission to approve PRs is needed. Keep deployment and database secrets out of this job.

See [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions) and [the pinned action inputs](https://github.com/anthropics/claude-code-action/blob/v1.0.296/action.yml).

## 3. RGC engineering

The structural review works on its own. RGC projects add [RGC-LABS/rgc-engineering](https://github.com/RGC-LABS/rgc-engineering/blob/v0.11.0/HOW-TO-USE.md). It is private: never copy its files into a public project. This page pins v0.11.0; if a later release exists, update the version and commit in the example below and in the workflow together.

The project's record is a committed `rgc-engineering.yaml`, made with the maintainer through `/rgc-engineering:decision-helper`. Without it, set up the standalone review, then make the record now or in a new conversation (a separate session or a subagent), and add the RGC steps once it is committed. The plugin, if missing:

```sh
claude plugin marketplace add RGC-LABS/rgc-engineering
claude plugin install rgc-engineering@rgc-engineering
```

Preserve approved divergences. `/rgc-engineering:compliance-check` runs the interactive assessment of the last commit. A local plugin does not appear on GitHub runners.

**CI for v0.11.0.** With the record committed, vendor the organisation's paired, unmodified checker and standard from the same release. Run this from the repository root with an authenticated GitHub CLI, after confirming the destination is new:

```bash
set -euo pipefail
version=v0.11.0
ref=e7e58029d621e43028ce5add87806871d1aca09e
dest="vendor/rgc-engineering/$version"
test ! -e "$dest"
mkdir -p "$dest"
for file in check.mjs standard.json; do
  gh api -H 'Accept: application/vnd.github.raw+json' \
    "repos/RGC-LABS/rgc-engineering/contents/skills/compliance-check/scripts/$file?ref=$ref" \
    > "$dest/$file"
done
node "$dest/check.mjs" check --project . --as-of "$(date -u +%F)" --out "$(mktemp -d)"
```

The last line needs Node 22+ and a Git that supports `git --no-lazy-fetch rev-parse --git-dir`: Apple Git 2.39.5 fails, and the checker then misleadingly reports a missing repository; Git 2.53 works. The checker reads committed files. Exit 0 means a report was produced, even with findings; exit 2 means the check could not run. The workflow reads the checker from the base commit and assesses the merge commit. Claude reads the report and examines changed code for issues requiring judgement. Platform evidence can remain unknown. No extra private checkout token is needed in CI.

This feeds the review. For a full TEST-003 report comment follow [the separate advisory workflow](https://github.com/RGC-LABS/rgc-engineering/blob/v0.11.0/.github/workflows/compliance.yml). On upgrade land the new pair before changing the workflow path, and review the project's answers against the new release.

**Standalone option** — Remove setup-node, the assessment step, the prompt line referencing `steps.rgc`, and RGC-specific text in both Markdown files. Keep the structural checks.

## 4. Roll out

The workflow reads its policy from the base branch and never falls back to a pull request's copy.

- Where the maintainer pushes to the default branch: commit `.github/`, and `vendor/rgc-engineering/` with RGC, and push. A push runs no review. Then open a small pull request to see the first one.
- Where changes reach that branch only through pull requests: land the policy files first, then the workflow in a second pull request, which can itself start a paid review.

| Template | Target | Purpose |
| --- | --- | --- |
| [prompt.md](../assets/prompt.md) | `.github/agentic-pr/prompt.md` | Investigation order and commands |
| [instructions.md](../assets/instructions.md) | `.github/agentic-pr/instructions.md` | Project rules, examples and severity |
| [agentic-pr.yml](../assets/agentic-pr.yml) | `.github/workflows/agentic-pr.yml` | Trigger, pinned actions, tool approvals, budget, failure reason and verdict |

Commands and where-to-look lines belong in the prompt's `Project checks` line, for example:

> Project checks: the unit job runs `pnpm lint`, `pnpm typecheck` and `pnpm test` from the root. When contracts change, inspect both `packages/contracts` and `apps/importer` with `git diff BASE MERGE -- packages/contracts apps/importer`. Compare the reader with the compatibility rules in the base version of `docs/contracts.md`.

Rules, examples, exceptions and severity belong in `instructions.md`. Rules kept outside the repository (a skill in a home folder, a hosted design document) do not reach the runner; list them as a gap and offer to copy them in, naming their source. If a cited source cannot be found, say so rather than guessing what replaced it.

The example uses the latest Opus (`claude-opus-5-5`; move to the next Opus when one is released), 60 turns, 30 minutes and 16,384 output tokens per request and a $12 cap per run (`--max-budget-usd`). The turn and time limits do not cap the cost; the budget does. In testing, a three-file PR on Sonnet took 21 turns, 55 seconds and $0.44; Opus costs twice as much per token ($4 and $20 per million input and output tokens), so expect about double. Check the cap against the first runs.

The tool list is the reviewer's whole toolset only with `--permission-mode dontAsk`. Without it the action runs Claude in auto mode, where a classifier decides commands off the list: in testing, `python3 -c`, `node -e` and `bash -c` all ran under auto mode and were all refused under dontAsk. The list allows reads and searches (Read, Grep, Glob and the read-only Git commands); plain read-only commands such as `ls` also run. Keep test runners, build scripts and arbitrary shell commands off it. Skills from a plugin load without an entry.

## 5. Verify

- Run `actionlint` on the workflow if it is installed (the maintainer can add it with `brew install actionlint` on a Mac), inspect the entire diff and confirm the policy files and any checker files exist on the base branch. Check secret names only.
- With approval, open a harmless internal draft. Verify it skips, then mark it ready. Expect a short summary on the PR and in Actions, with no inline noise on a clean PR. On an approved disposable test PR introduce a clear synthetic contract break. Expect one inline comment on the changed line, a blocker in the summary and a failed job. Fix it and verify the latest run. A major-only result should pass. Comments post during the session (`classify_inline_comments: "false"`), so a comment GitHub refuses comes back to the reviewer and the summary names it.
- A missing verdict is an operational failure. Read the **Why the review failed** step: the action keeps Claude's own error out of the log, and that step prints it (`error_max_budget_usd` means the cap was reached). For an immediate authentication error re-enter the secret without spaces or newlines, check billing, model access and expiry. For missing comments verify write permissions, author eligibility and changed-line coordinates. For a large diff inspect skipped paths and turn limits. Never dump credentials or raw agent transcripts into CI logs.
- To pause spend disable the dedicated workflow in Actions. For a shared workflow disable only the review job. Revoke compromised credentials at the issuer and remove obsolete GitHub secrets.
