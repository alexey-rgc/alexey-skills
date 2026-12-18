# Bounded API review

Use this guide for the reviewer that calls a model provider directly, with one credential or
several. Do not install both workflows.
The controller sends diffs, trusted project rules and whatever files the model looks up to the
provider of each credential it uses: Anthropic, OpenRouter or OpenAI. Confirm the repository
allows this for each one. It never checks out or executes PR code. Its two tools only read and
search the merged files, and read a file as it was in the base branch. Preserve existing
external checks.

Its workflow runs on `pull_request_target`, which [setup](setup.md#1-decide-who-can-run-it)
forbids for the Claude Code reviewer. Here it is what keeps the secrets safe: GitHub runs the
workflow and the reviewer's code from the default branch, a pull request cannot change either,
and nothing from the pull request is checked out or run.

## Install locally

1. Copy the contents of [bounded](../assets/bounded/) into the repository's `.github/`.
   For an existing installation follow [Update an installed copy](#update-an-installed-copy).
   Keep other files intact. Keep the workflows separate from untrusted CI.
2. Adapt `ai-review/instructions.md` with the project's mandatory rules, examples, tests,
   severity and exceptions. Name where the project records its decisions: the checking step
   drops what a ruling already settles. The runner reads that file from the default branch.
   Never load rules from the merge.
3. Adapt `ai-review/config.mjs`, the one code file a project edits:
   - `rules`: the trusted files every call reads. Keep them short. Rules kept in another
     private repository can be checked out into their own folder, at a pinned commit, with a
     token that can only read that repository, and listed here.
   - `machineMade` and `tests`: the repository's generated files and its tests.
   - `riskFirst`: what is reviewed first, so that a review the limit stops has covered it.
   - `rotation`, when the maintainer chose rotation over failover, and `plan.weeklyReset` for
     a Claude plan ([Several credentials](#several-credentials)). The shipped `credentials`
     list already names every secret in [Credentials](#credentials): leave it as it is unless
     the order should differ or a name is added.
   - `model`, `budget` and `openai.model` only when the maintainer asks.
4. In `workflows/ai-review.yml` replace `REPLACE_WITH_GITHUB_LOGIN` with the GitHub logins of
   the people who may start a paid review, as a JSON list: `["ana","sam"]`. Everyone else
   opens drafts and gets the free checks; nothing is reviewed until a named person marks the
   pull request ready, pushes to it or starts the workflow by hand. The workflow finds the
   default branch itself. If the maintainer has not named anyone, write their own login
   (`gh api user --jq .login`) and say in the hand-over that the list holds only them.
5. Keep both workflow files as they are named. `ai-review.yml` is the paid review and must
   stay its own file: CI jobs must not react to `ready_for_review`, or every check that ran on
   the draft runs again when it is marked ready. `ai-review-size.yml` runs on every pull
   request, drafts included, with no secret: it reports how the review would split the change
   and runs the reviewer's tests when a pull request changes the reviewer. When this replaces
   a review job, follow [running](running.md#replace-or-update-an-installed-review).
6. Run `node --test .github/ai-review/*.test.mjs` with Node 24 from the repository. A few
   tests use example paths that fit the shipped config (the order of review, the skipped
   files, the tests): after changing `riskFirst`, `machineMade` or `tests`, correct those
   examples, not the code.
   Parse the workflow YAML, run actionlint if installed, and inspect all new files.
   Report any tests skipped. Never trigger paid calls or modify remote settings during setup.
7. See how the largest recent change would be split. This reads Git only and calls no API.
   Run it from the repository root, with that change's base and merge commits:

   ```sh
   BASE=<base commit> MERGE=<merge commit> node --input-type=module -e "
   import { changes } from './.github/ai-review/git.mjs'
   import { plan } from './.github/ai-review/review.mjs'
   const { work, whole, skipped, unsupported } = plan(changes(process.env.BASE, process.env.MERGE))
   console.log({ batches: work.length, wholeBytes: Buffer.byteLength(JSON.stringify(whole)),
     skipped: skipped.map((f) => f.path), unsupported: unsupported.map((u) => u.path) })"
   ```

   With no merged change yet, skip this and say so.
   `wholeBytes` above 1,500,000 or any `unsupported` file makes the review incomplete. Generated
   files missing from `skipped` belong in `machineMade`. A 171-file change gave 25 batches.

## Hand over

Start with the warnings and end with the next steps of the hand-over in
[SKILL.md](../SKILL.md#hand-over-in-one-message), items 1 and 6; the rest is here.
Name the files, who may start a paid review, coverage limits, unseen rules and any missing CI.
Explain that the job reviews eligible same-repository PRs, into any branch, after the workflow
lands on the default branch.
A missing review, blocker or incomplete coverage warrants investigation. A non-green
status blocks merging only if the repository requires it.

Give these steps with the actual repository name, or `OWNER/REPO` and a note when the
repository has no GitHub remote yet, and from [Credentials](#credentials) the recipe of each
credential the maintainer chose. When the answer does not say whether a key spends purchased
credits or a plan's monthly credits, give the key's steps and the plan's steps marked "only
with a plan's monthly credits". Never ask for a key or token.

1. In GitHub Settings → Environments create `ai-review` and restrict its deployment branches
   to the default branch. Do this before the first run: GitHub creates a missing environment,
   with no rule at all, the first time a job names it, and an environment without that branch
   rule restricts nothing. Confirm environment support and protect the default branch and
   workflow changes. If this protection is unavailable, flag the gap before activating the
   reviewer. Creating the environment needs admin rights on the repository. With write access
   only, repository secrets of the same names work with no change to the workflow, but
   everyone who can push a workflow can then read them. Offer it as a stopgap: once an admin
   has made the environment, set the secrets there and delete the repository ones.
2. Set each credential as a secret of that environment, pasted at the hidden prompt:
   `gh secret set NAME --env ai-review --repo OWNER/REPO`. Then `gh secret list --env ai-review
   --repo OWNER/REPO` shows which are set. A secret that is not set is skipped. A secret is
   restricted only when it lives in the environment and no repository secret has the same
   name: any workflow on any branch can read a repository secret. Check `gh secret list --repo
   OWNER/REPO` and have the maintainer delete each one that repeats a name here. The same holds
   for a token that reads rules from a private repository.
3. After owner rollout, verify on a small approved PR. Check head status, PR summary,
   inline comments and the job summary, whose "Ran on" line names the credential and model
   that answered. Only retire old credentials after successful cutover and confirming no
   other job uses them.

## Credentials

Set one or several. Each is one secret; the names below work with no change to any file.

| Credential | Secret | Reviews run on | Recipe |
| --- | --- | --- | --- |
| Anthropic API key | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_2` | Claude Opus 5.5, billed by Anthropic | [Anthropic API key](#anthropic-api-key) |
| Claude plan token | `CLAUDE_CODE_OAUTH_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN_2` | Claude Opus 5.5, on the plan's usage limits | [Claude plan token](#claude-plan-token) |
| OpenRouter key | `OPENROUTER_API_KEY` | Claude Opus 5.5, billed by OpenRouter | [OpenRouter key](#openrouter-key) |
| OpenAI API key | `OPENAI_API_KEY`, `OPENAI_API_KEY_2` | `gpt-6.2-sol`, billed by OpenAI | [OpenAI API key](#openai-api-key) |

As of 2026-12-18 the Anthropic API key is the path measured on real pull requests. The Claude
plan, OpenRouter and OpenAI paths pass their tests against stand-ins built from each provider's
documentation, and none has yet run against the real service. Tell the maintainer so, and check
the first review on each: the job log says which credential every conversation ran on. If one
misbehaves, delete its secret; the review then runs on the others.

### Anthropic API key

1. In Claude Console create a dedicated workspace with a monthly spend limit agreed by the
   owner. Create an API key scoped to it. If the Console asks where the key will be used,
   choose **Somewhere else**.
2. Set it as `ANTHROPIC_API_KEY`.

To pay with the monthly API credits of a Claude plan, link them first. Ultra includes $200 of
API credits a month (Max: $100), separate from the plan's usage limits. They pay for direct API
calls, which is what this reviewer makes. They do not pay for the Claude Code reviewer, whose
GitHub Action Anthropic excludes. The plan's owner does this once:

1. On claude.ai open **Settings → Billing → API credits** and choose **Link organization**. A new
   subscriber can do this after seven days on the plan.
2. Pick the Console organization that should receive the credits, or create one. Choose with care:
   a plan links to one organization, an organization takes credits from one plan, and only
   Anthropic support can change the link.
3. Accept the terms. No payment card is needed.
4. In the Console switch to that organization and create the key there. A key from any other
   organization does not use the credit.

- The credit refreshes each billing cycle and does not roll over. It is spent before purchased credits.
- It belongs to the whole organization: anything else using its keys draws on the same amount.
- When it runs out and the organization has no purchased credits, requests stop. With another
  credential set, the review goes on there; with none, reviews end incomplete until the next
  cycle. Buying credits or turning on auto-reload keeps them running, at extra cost.
- A run's limit is $5 to $25 by the size of the change, so $200 covers at least 8 of the
  largest runs a month. Two measured reviews: 27 files cost $2.51, 62 files $3.85. Each push to
  a ready PR is a run.

Source: [Monthly API credits](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans),
read 2026-12-17.

### Claude plan token

Spends a Claude plan's usage limits, through the Claude CLI. No API bill.

1. The plan's owner runs `claude setup-token` and signs in with the account that should pay.
2. Set the token it prints as `CLAUDE_CODE_OAUTH_TOKEN`. It lasts a year: note when to renew it.

One conversation is one run of the CLI, at the version the workflow pins: the reviewer's own
prompt, no built-in tool, an empty home folder, the same two lookups, and of the job's secrets
that token only. Plan usage is not billed and counts towards the run's limit at the API's
prices. The plan's limits are shared with its owner's own Claude use.

### OpenRouter key

Runs the same Claude models through OpenRouter, on its prepaid credits.

1. On openrouter.ai buy credits and create an API key for this repository, with a credit limit.
2. Set it as `OPENROUTER_API_KEY`.

The reviewer asks OpenRouter for Anthropic's own servers only, and counts cost at Anthropic's
list prices, which OpenRouter charged for these models on 2026-12-18. OpenRouter adds a fee
when credits are bought. A manual run's `model` input applies here too: the names OpenRouter
uses are in `openrouter.models` of `config.mjs`.

### OpenAI API key

Runs the review on a GPT model through OpenAI's Responses API: the same rules, batches, lookups
and checking step, another model. The prompts were measured on Claude only, so expect findings
to differ, and compare the first reviews before relying on them.

1. Only with a ChatGPT plan's monthly API credits: claim them, as described below.
2. On platform.openai.com, in the organization that should pay, create a project for this
   repository, give it a monthly budget, and create an API key in it.
3. Set it as `OPENAI_API_KEY`.

ChatGPT Pro and Business plans include monthly API credits: Pro $100, $200 or $500 a month,
by its tier; Business $20 a month for each Standard seat and $100 for each Premium seat,
pooled, at most $500 a workspace. Plus, Go, Free and Enterprise have none. The plan's owner
claims them once:

1. The subscription must be at least seven days old, and the ChatGPT account and the API
   account must use the same email address.
2. Claim the credits in ChatGPT under **Settings → Billing**, or on platform.openai.com under
   **Billing**. They go to the one API organization linked there: the key of step 2 above must
   come from a project of that organization.

- The credits refresh monthly and do not roll over.
- When they run out and the organization has no other credit, OpenAI refuses requests. With
  another credential set, the review goes on there.
- A key whose organization may not use the model is left like a spent one: the review goes on
  with the next credential, and the summary says why.
- The model and its prices are `openai` in `config.mjs`: `gpt-6.2-sol` at $2 and $10 per
  million input and output tokens, twice the input price for a request above 272,000 tokens.
  Only a model priced there can be used.

Source: [ChatGPT API credits](https://developers.openai.com/api/docs/guides/chatgpt-api-credits),
read 2026-12-18.

### Several credentials

With more than one secret set, each backs up the others. `credentials` in `config.mjs` is the
order of use: when the maintainer named a credential to use first, move its line to the top.
`rotation` says how a run starts:

- `failover` (shipped): every run starts on the first credential that is set and moves on only
  when that one fails.
- `rotate`: each run starts on the next credential, to spread the use over them, and the
  others still back it up. A re-run starts where the stopped attempt did.

In both, a Claude plan goes first in the 48 hours before its weekly limit resets, so that what
is left of its week is not lost. Write that time, in UTC, as `plan.weeklyReset`
(`'Friday 19:00'`), or as `weeklyReset` on one credential when two plans reset on different
days. Without it the order of the list holds.

Rotate among credentials that run the same model. With an OpenAI key in the rotation, reviews
alternate between Claude and GPT and their findings are harder to compare: keep it last, as a
backup, unless the maintainer wants that.

For a third key of one kind, or a secret under another name, add a line to `credentials` and a
line with the same name to the `env` of the Review step in `ai-review.yml`. A test fails when
the two lists differ.

| What happens | What the review does |
| --- | --- |
| No credit, a usage or spend limit, a refused key or token, a model the key may not use | Leaves that credential for the rest of the run and starts the conversation again on the next. Finished work is kept, and the summary names the reason |
| A short rate limit or an overloaded provider | Waits and retries, four times, then as above |
| One Claude plan conversation that runs out of its turns | Asks that conversation again on the next credential. The plan stays in use for the others. With no other credential, that piece of work fails alone |
| The run's own limit | Stops and saves. It never changes the credential |
| No credential left | Stops, posts what it has, and names the `@codex review` comment for a repository connected to Codex |

## How it reviews

- **Impact, not only the diff.** The step that finds problems and the step that checks them can
  both read and search the whole merged repository, at high effort. `impact` in `explore.mjs`
  tells them to name what a change alters, search for everything that depends on it, and follow
  the effect into files the change never touched. A conversation has 19 rounds of 12 lookups.
- **Batches** of up to 12 files and 600 changed lines, eight at a time; large patches split.
  The riskiest go first, in the order of `riskFirst`, then other code, then tests that do not
  sit beside their code. The first call caches the rules and the others read them from the
  cache. A file the reviewer leaves out is asked for once more. Generated files and lockfiles
  are skipped and named.
- **One pass over the whole change** (up to 1,500,000 bytes, tests left out): effects between
  files, and documents the change makes stale. Batches never judge those.
- **Only blockers and majors.** A finding is a claim until the second step has read the code,
  its callers and the recorded decisions. It drops what is wrong, settled or a duplicate.
- **Settled by the pull request itself.** A recorded decision settles a finding, also one the
  same pull request adds. The checking step reads the deciding document as merged and as it
  was in the base branch, and says which settles it. Text already in the base drops the
  finding. Text only the pull request adds keeps it out of the blockers and majors, but the
  review lists it under its own heading, with the document and the words, so the maintainer
  can disagree. The reviewer takes the model's word for the source and does not compare the
  quote with the base file, and the next push does not list it again.
- **At most ten comments**, blockers first. The rest are in the job summary.
- **After a push** only files that changed since the last complete review are reviewed, and
  its blockers are checked again. Starting the workflow by hand reviews everything.
- **Any base branch.** A pull request is compared with the branch it goes into, by the reviewer
  on the default branch. A part of a larger piece of work, opened into that work's own branch,
  pays for its own change only. When the larger branch goes to the default branch, a file gets
  no batch, and the whole-change pass still reads it, when its merged content is what a part's
  complete review read and every commit that changed it on that branch is the merge of a
  reviewed part with no blocker on the file. A direct push to the branch, a part merged
  unreviewed or a blocker left on the file sends it back to the detailed pass. As of 2026-12-18 no pull request into another branch has run on GitHub:
  on the first one, check that the `ai-review` environment admits the job.
- **Resume.** Finished batches, the whole-change pass and checked findings are saved as an
  artifact for seven days. The next run of the pull request reuses what still matches, also
  when the base branch has moved, and pays for the rest. A review after a push covered the
  changed files only, so only a re-run of its job reuses it; the summary names the right way.
  Choose `fresh` on a manual run to start over. Saved work is taken only from a run of this
  workflow: one a pull request started, or one started by hand whose commit is on the default
  branch. That branch's name is not enough for the second, since a tag or a branch can carry
  it with a workflow file of its own. A commit that cannot be checked is not on it, and the
  review then pays again.
- **Only a confirmed blocker fails the review.** An unreviewed file, an unfinished whole-change
  pass or an unchecked finding makes it incomplete, never passed.

A run may spend an estimated $4 plus $1 for each batch, at most $25, at Opus 5.5's $4 and $20 per
million input and output tokens, or at the prices of the model another credential runs. The label `review-budget:40` on the pull request, or the
`budget` input of a manual run, sets another amount, at most $50. The batches leave a quarter of
the limit to the whole-change pass and a fifth to checking the findings. Each call reserves its
input and 32,768 output tokens, then is charged what it used; a lost reply keeps its
reservation and a refused one, which is not billed, none. At the limit the review posts what it
found, names the files it did not review and gives the command that continues from the saved
work. The amounts, the models and their prices are in `config.mjs`: only a model priced there
can be used, and a manual run can name another one of them. Each push can start a new run:
compare the reported cost over the first five.

## Why it works this way

The version before this one reviewed a 171-file PR in 28 batches. It cost about $9 and raised
38 comments: 5 were real, 10 partly, and none of its 9 blockers was real. Most false ones came
from a batch that could not see the rest of the repository. The next version let only the
checking step see it; its owner rightly refused that, because a change's worst effect is often in
code the diff does not show. So never take the tools from either step, do not remove the checking
step or the whole-change pass to save time, and do not ask for minor findings, coverage evidence
or a summary per batch: those made most of the output.

Both versions then reviewed the same 8-file PR with seven planted bugs and one harmless change,
on 2026-12-16. The earlier one took 90 seconds and $1.00, found six bugs and half of the seventh: it
saw that a model's input had changed, not that old vectors would be reused because the version
stayed the same. This one took 2 min 25 s and $2.13 and found all seven, that one included.
Neither raised a false alarm. It is one run of each on a small PR: cost and accuracy on a large one
are not measured. This one posted one bug twice, because two checks each held one of the reports;
findings on one file are now checked together.

## Update an installed copy

Copy every `.mjs` file and the `fixtures` folder over the installed ones, except `config.mjs`.
Keep the project's `config.mjs` and `instructions.md`, and add to `config.mjs` any entry the
new template has and it lacks. An installation from before `config.mjs` existed kept its rule
files in `run.mjs` and its `machineMade` and `isTest` in `review.mjs`: move them into the new
`config.mjs`. Merge `ai-review.yml` by hand and keep its list of names: its Review step now
has one `env` line for each secret in `credentials`. Add `ai-review-size.yml` if it is missing. Then run the tests. The workflow runs the default
branch's version, so a PR that updates the reviewer is still reviewed by the old one: land the
update first, as [running](running.md#replace-or-update-an-installed-review) describes. Work
saved by the old version is not reused by the new one.
