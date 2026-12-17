# Bounded API review

Use this guide for the direct Anthropic API path. Do not install both workflows.
The controller sends diffs, trusted project rules and whatever files the model looks up to
Anthropic. Confirm the repository allows this. It never checks out or executes PR code. Its two
tools only read and search the merged files. Preserve existing external checks.

## Install locally

1. Copy the contents of [bounded](../assets/bounded/) into the repository's `.github/`.
   For an existing installation merge changes by hand. Keep other files intact. Use the
   actual default branch in the trigger. Keep the workflow separate from untrusted CI.
2. Adapt `ai-review/instructions.md` with the project's mandatory rules, examples, tests,
   severity and exceptions. Name where the project records its decisions: the checking step
   drops what a ruling already settles. The runner reads that file from the default branch.
   Include relevant rules directly or add trusted files to the list in `run.mjs`. Keep them
   short, since every call reads them. Rules kept in another private repository can be checked out
   into their own folder, at a pinned commit, with a token that can only read that repository.
   Adjust `machineMade` and `isTest` in `review.mjs` to the repository's generated files and tests. Never load rules from the merge.
   The workflow names `main` in its trigger and in two conditions: change all three.
3. Give the review its own workflow file. CI jobs must not react to `ready_for_review`, or
   every check that ran on the draft runs again when it is marked ready. When this replaces a
   review job, follow [running](running.md#replace-or-update-an-installed-review).
4. Run `node --test .github/ai-review/review.test.mjs` with Node 24 from the repository.
   Parse the workflow YAML, run actionlint if installed, and inspect all new files.
   Report any tests skipped. Never trigger paid calls or modify remote settings during setup.
5. See how the largest recent change would be split. This reads Git only and calls no API.
   Run it from the repository root, with that change's base and merge commits:

   ```sh
   BASE=<base commit> MERGE=<merge commit> node --input-type=module -e "
   import { changes } from './.github/ai-review/git.mjs'
   import { plan } from './.github/ai-review/review.mjs'
   const { work, whole, skipped, unsupported } = plan(changes(process.env.BASE, process.env.MERGE))
   console.log({ batches: work.length, wholeBytes: Buffer.byteLength(JSON.stringify(whole)),
     skipped: skipped.map((f) => f.path), unsupported: unsupported.map((u) => u.path) })"
   ```

   `wholeBytes` above 1,500,000 or any `unsupported` file makes the review incomplete. Generated
   files missing from `skipped` belong in `machineMade`. A 171-file change gave 25 batches.

## Hand over

Name the files, coverage limits, unseen rules and any missing CI. Explain that the job
reviews eligible same-repository PRs to the default branch after the workflow lands there.
A missing review, blocker or incomplete coverage warrants investigation. A non-green
status blocks merging only if the repository requires it.

Give these steps with the actual repository name. To pay with Ultra's credit, the section below
comes first.

1. In Claude Console create a dedicated workspace with a monthly spend limit agreed by
   the owner. Create an API key scoped to it. If the Console asks where the key will be used,
   choose **Somewhere else**. Never ask for its value.
2. In GitHub Settings → Environments create `ai-review`. Restrict deployment branches
   to the default branch and add the environment secret `ANTHROPIC_API_KEY`. Confirm
   environment support and protect the default branch and workflow changes. If this
   protection is unavailable, flag the gap before activating the reviewer.
   Creating the environment needs admin rights on the repository. With write access only, a
   repository secret of the same name works with no change to the workflow, but everyone who can
   push a workflow can then read it. Offer it as a stopgap: once an admin has made the
   environment, set the secret there and delete the repository one.
3. After owner rollout, verify on a small approved PR. Check head status, PR summary,
   inline comments and the job summary. Only retire old credentials after
   successful cutover and confirming no other job uses them.

## Pay with Ultra's monthly credit

Ultra includes $200 of API credits a month (Max: $100), separate from the plan's usage limits.
They pay for direct API calls, which is what this reviewer makes. They do not pay for the Claude
Code reviewer, whose GitHub Action Anthropic excludes. The plan's owner does this once:

1. On claude.ai open **Settings → Billing → API credits** and choose **Link organization**. A new
   subscriber can do this after seven days on the plan.
2. Pick the Console organization that should receive the credits, or create one. Choose with care:
   a plan links to one organization, an organization takes credits from one plan, and only
   Anthropic support can change the link.
3. Accept the terms. No payment card is needed.
4. In the Console switch to that organization, then follow the steps under
   [Hand over](#hand-over). A key from any other organization does not use the credit.

Good to know:

- The credit refreshes each billing cycle and does not roll over. It is spent before purchased credits.
- It belongs to the whole organization: anything else using its keys draws on the same $200.
- When it runs out and the organization has no purchased credits, requests stop and reviews end
  incomplete until the next cycle. They never fall back to the Claude plan. Buying credits or
  turning on auto-reload in the Console keeps reviews running, at extra cost.
- At the $12 cap, $200 covers at least 16 runs a month. Each push to a ready PR is a run.

Source: [Monthly API credits](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans),
read 2026-12-17.

## How it reviews

- **Impact, not only the diff.** The step that finds problems and the step that checks them can
  both read and search the whole merged repository, at high effort. `impact` in `explore.mjs`
  tells them to name what a change alters, search for everything that depends on it, and follow
  the effect into files the change never touched. A conversation has 19 rounds of 12 lookups.
- **Batches** of up to 12 files and 600 changed lines, eight at a time; large patches split.
  The first call caches the rules and the others read them from the cache. A file the reviewer
  leaves out is asked for once more. Generated files and lockfiles are skipped and named.
- **One pass over the whole change** (up to 1,500,000 bytes, tests left out): effects between
  files, and documents the change makes stale. Batches never judge those.
- **Only blockers and majors.** A finding is a claim until the second step has read the code,
  its callers and the recorded decisions. It drops what is wrong, settled or a duplicate.
- **At most ten comments**, blockers first. The rest are in the job summary.
- **After a push** only files that changed since the last complete review are reviewed, and
  its blockers are checked again. Starting the workflow by hand reviews everything.
- **Only a confirmed blocker fails the review.** An unreviewed file, an unfinished whole-change
  pass or an unchecked finding makes it incomplete, never passed.

A run stops at an estimated $12, at Opus 5.5's $4 and $20 per million input and output tokens.
Each call reserves its input and 32,768 output tokens, then is charged what it used; a lost
reply keeps its reservation. Check the prices in `claude.mjs` before changing models. Each push
can start a new run: compare the reported cost over the first five.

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

Copy every `.mjs` file over the installed ones and keep the project's `instructions.md`, its
list of rule files in `run.mjs` and its changes to `machineMade` and `isTest`. Merge the
workflow by hand, then run the tests. The workflow runs the default branch's version, so a PR
that updates the reviewer is still reviewed by the old one: land the update first, as
[running](running.md#replace-or-update-an-installed-review) describes.
