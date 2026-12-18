---
name: agentic-pr
description: Set up, adapt, update or troubleshoot Claude reviews of pull requests in GitHub Actions. Use when a team wants automatic PR feedback, inline findings, a configurable review prompt, structural checks or advisory RGC engineering checks alongside CI; also when an installed AI review failed, is slow, costly or noisy, or its comments need checking.
---

# Agentic PR review

If a review is already installed and the request is about its result, speed, cost or comments, or
about updating or replacing it, follow [running](references/running.md). To set one up, go on here.

Start in the target repository. Inspect, read-only, before the question below; read the guide and the [templates](assets/) of the chosen reviewer after its answer:

- existing workflows, contributor rules, package scripts, architecture docs and `rgc-engineering.yaml`;
- whether the team works through pull requests (`gh pr list --state all --limit 5`) and the default branch (`gh repo view --json defaultBranchRef`);
- who can push (`gh api repos/OWNER/REPO/collaborators`) and whether the plan is free (`gh api repos/OWNER/REPO/branches/BRANCH/protection` answers 403 and asks for an upgrade);
- rules that live outside the repository, such as a skill in a home folder or a hosted document. The runner cannot read them.

## Choose one reviewer

How the reviews are paid for decides the reviewer. If the maintainer has not said, ask before
writing any file. Say first, in one line of at most fifteen words, what you found, such as
"Default branch `main`, no AI review installed yet."; if no GitHub remote confirms the default
branch, name the local one. Do not explain the reviewers or list what you will build yet.

**With a tool that asks the user** (`AskUserQuestion` in Claude Code, or its like in another
agent), ask through it, in one call with these two questions and nothing else:

1. Header `Paid by`, several answers allowed: "How should the AI reviews of pull requests be
   paid for? Pick one or more: each backs up the others."
   - `Anthropic API key`: Purchased credits, or the monthly API credits of a Max or Ultra plan.
   - `Claude plan token`: The plan's own usage limits, no API bill.
   - `OpenAI API key`: Purchased credits, or the monthly API credits of a ChatGPT Pro or
     Business plan. Reviews then run on GPT, not Claude.
   - `OpenRouter key`: The same Claude models, billed through OpenRouter.
2. Header `Several keys`, one answer: "With more than one credential, two keys of one kind
   included, how should they be used?"
   - `Failover (Recommended)`: The first is used until it fails, then the next takes over.
   - `Rotation`: Each review starts on the next one, to spread the use; the others back it up.
   - `Just one key`: Nothing to choose.

**Without such a tool**, make this the rest of your first message, word for word and without
the quote marks:

> How should the reviews be paid for? Pick one or more.
>
> 1. **Anthropic API key**: purchased credits, or the monthly API credits of a Max or Ultra plan.
> 2. **Claude plan token**: the plan's own usage limits, no API bill.
> 3. **OpenAI API key**: purchased credits, or the monthly API credits of a ChatGPT Pro or
>    Business plan. Reviews then run on GPT, not Claude.
> 4. **OpenRouter key**: the same Claude models, billed through OpenRouter.
>
> With more than one (two keys of one kind count), each backs up the others. Then also say
> which: **failover**, the first is used until it fails, or **rotation**, each review starts
> on the next one.

| Answer | Reviewer | Recipe |
| --- | --- | --- |
| A Claude plan token and nothing else | Claude Code, secret `CLAUDE_CODE_OAUTH_TOKEN` | [setup §2 A](references/setup.md#2-connect-claude) |
| Anything else: one key, or several credentials of any kind | Bounded API, one secret for each | [bounded: credentials](references/bounded.md#credentials) |
| Purchased Anthropic credits in a project that needs the bundled RGC checker | Claude Code, secret `ANTHROPIC_API_KEY` | [setup §2 B](references/setup.md#2-connect-claude) |

Never pair a plan's monthly API credit with the Claude Code reviewer: Anthropic does not let the
credit pay for runs of its GitHub Action, even with an API key from the linked organization.

Preserve an existing installation's authentication and required checks. For a new standalone
API installation, use [bounded review](references/bounded.md) and follow its setup and
handover instead of the Claude Code steps below. Use that path for explicitly requested
bounded API reviews. Never replace an existing repository's custom rules, plugin pins or
checker with generic defaults. Keep just one active reviewer. For OAuth, tool-based reviews
or projects requiring the bundled RGC checker, follow the Claude Code path below. State
that this path relies on reported coverage and requires trusted workflow writers.

Both paths use Opus 5.5; on the bounded path an OpenAI key runs `gpt-6.2-sol` instead. The
Claude Code path has a $12 budget per run. The bounded path sizes
its limit by the change, $4 plus $1 per batch up to $25, resumes an interrupted review from
saved work, reviews pull requests into any branch, and starts a paid review only for the people
its workflow names. The bounded path runs at high effort with 32,768 output tokens per request,
the Claude Code path with 16,384. Both read the whole repository and trace what a change
affects, files it never touched included.
Report only blockers and majors, each checked against the code and the recorded decisions
before it is posted: the problem, the scenario and the fix, in a few sentences. Post at most ten
comments and one short summary per run. Keep settings, credentials, paid calls,
commits and pushes with the maintainer unless explicitly authorized.

## Set up Claude Code

Build the review without asking first: the files stay on this machine until the maintainer commits them. If the repository has no CI, the review becomes its only workflow; do not add other jobs.

- Adapt [the prompt](assets/prompt.md) and [the review instructions](assets/instructions.md) into `.github/agentic-pr/`. The prompt's `Project checks` line names each check, its command and the job that runs it, or says that no CI job runs them, and where to look when a given path changes. `instructions.md` holds the project's rules with their source paths, one project change to catch and one to ignore in place of the template's example, exceptions (experiments, lockfiles, generated files) and severity.
- Adapt [the workflow](assets/agentic-pr.yml) into `.github/workflows/agentic-pr.yml`, or integrate its job once into an existing workflow after checking job names, events and workflow-wide permissions. Prefer its own file: `ready_for_review` in a shared workflow runs every CI job again when a draft is marked ready. Reviews run on pull requests into the default branch. Keep `--permission-mode dontAsk`, and keep the allowed tools in sync with the prompt.
- With a committed `rgc-engineering.yaml`, vendor the checker yourself ([setup §3](references/setup.md#3-rgc-engineering)) and keep the RGC steps. Without one, remove them (the standalone option there).
- Validate locally: parse the YAML, run `actionlint` if it is installed (do not install it), and read every file you wrote in full; new files are untracked, so `git diff` does not show them. Never claim the review ran from a syntax check.

Do not commit, push, set secrets, change GitHub settings or trigger a billed run. Those belong to the maintainer, or wait for their explicit go.

## Hand over in one message

Short, in this order. If another agent started you, return the message word for word so it reaches the maintainer unchanged, not a summary of it.

1. **Warnings, one line each, only those that apply.**
   - No pull request ever, in bold: the review runs only on pull requests, so in a workflow that merges locally and pushes it never runs.
   - No CI before: this review is the repository's only CI pipeline, and nothing runs the project's tests or lint.
   - Free plan: the review advises but cannot block a merge.
2. **What you set up:** the files; Opus 5.5, 60 turns, 30 minutes and a 12 USD budget per run with 16,384 output tokens per request; reviews on pull requests into the default branch, "let me know if you want other branches".
3. **Gaps, in one paragraph:** rules the runner cannot see or whose source is missing, rules you noticed that no test enforces, stale docs. Missing CI is already a warning; leave it out. End by offering to patch them yourself.
4. **Connect Claude, step by step:** the recipe in [setup §2](references/setup.md#2-connect-claude) for the way of paying they chose, with the real `OWNER/REPO`. Say that everyone with write access, by name, can read the secret through a pull request that edits the workflow. Never ask for the value.
5. **RGC engineering:** with `rgc-engineering.yaml`, say the RGC checks are included. Without it, say the review runs without them for now and offer two ways to make the file: you run `/rgc-engineering:decision-helper` now, or it runs in a new conversation (a separate session or a subagent) while this setup goes on. Once the file is committed, you vendor the checker and add the RGC steps.
6. **Next:** how the files reach the default branch ([setup §4](references/setup.md#4-roll-out)), then a small pull request to see the first review. Say that the review starts working only once the files are there. From then on, open pull requests as drafts and mark them ready when the checks pass: that, and each push after it, starts a paid review. Comments appear under `github-actions[bot]`.

Treat a request for advice as advice only.
