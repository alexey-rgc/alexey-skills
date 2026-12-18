# Run and maintain the review

For both reviewers, once one is installed. "Bounded" marks what applies to the
[API reviewer](bounded.md) only.

## Day to day

- **Open every pull request as a draft.** Drafts get the ordinary checks but no AI review. Fix
  failing checks there, then mark it ready: that starts the paid review. Each later push starts
  another one and cancels the one running, and what the cancelled run spent is still billed.
- **Who starts it.** Bounded: only the people named in `ai-review.yml`. From anyone else,
  marking a pull request ready or pushing to it starts nothing; a named person converts it to
  draft and marks it ready again, or starts the workflow by hand.
- **Where the output is.** Comments on changed lines and the short summary are posted on the pull
  request by `github-actions[bot]`. Everything else is in the job summary: open the run in Actions
  and scroll below the job graph. A clean review leaves no line comments.
- **Rerun only the review.** Bounded: `gh workflow run ai-review.yml -f pr=NUMBER`, on a pull
  request that is not a draft. It covers everything and reuses the saved work of the last seven
  days that still matches, so an interrupted full review pays only for the rest. To continue a
  review that followed a push, re-run its job instead (`gh run rerun RUN_ID`), as its summary
  says; `-f fresh=true`
  starts over, `-f budget=40` sets that run's limit and `-f model=` names another priced model.
  Claude Code: `gh run rerun RUN_ID`. Either is a new paid run, so ask first.
- **A larger change.** Bounded: the size job on every pull request says how many batches the
  review needs and warns when the usual limit will not cover it. Split the change, or add the
  label `review-budget:40` to the pull request before marking it ready.
- **Is it still working?** Bounded logs a line per batch with the time, calls and dollars so far.
  Read it on the run's page: `gh run view --log` shows nothing until the job ends.

## When a review fails

Investigate read-only first, and change nothing until the maintainer has seen the result.

1. **Name the kind of failure.** A confirmed blocker; an incomplete review (files left out, the
   whole-change pass unfinished, a finding not checked, the budget reached); or a run that broke
   before it had a result (credential, outage, time limit). Only the first is about the code.
   Bounded: the summary says which credential and model answered, why an incomplete review
   stopped (the spending limit, no credit, a usage limit, a refused key) and gives the command
   that continues it from the saved work.
2. **Check every finding** against the merged code, its callers, its tests and the recorded
   decisions. Sort them into real, partly real, already decided and wrong. Never start fixing from
   the comment alone: in one review of 171 files none of the nine "blockers" was one, and 23 of the
   38 comments were wrong or already decided. With many findings, share them among subagents.
3. **Report once, in one table:** the finding, what you found, the proposed fix, and whether it
   needs the maintainer's decision. Add any serious problem you met while checking.
4. **Fix what the maintainer approves.** Never relax the verdict or a test to turn the check green.
5. **Fix the cause of false findings** in `instructions.md`: the missing rule or exception, or where
   decisions are recorded. Keep the step that checks findings.

## When it is slow, costly or noisy

Read the timings in the log before changing anything. What made a real 12-minute, $9 review slow
was long answers, the rules paid for again on every call, and few calls at once; not the diff.
Ask for less output before raising a budget or a time limit. A bigger budget does not make a better
review. Bounded: check a large change's size first, free, with the command in
[bounded](bounded.md#install-locally).

## Replace or update an installed review

- **One reviewer.** Take the old review job out in the same change. If it lived in a shared CI
  workflow, also remove `ready_for_review` from that workflow's triggers: left behind, it reran
  every check, a 13-minute image build included, each time a draft was marked ready.
- **Land it on the default branch first.** The bounded workflow always runs the default branch's
  version, and the Claude Code one reads its policy from there. A pull request opened from a branch
  that holds the update is still reviewed by the old version. Tell the maintainer to hold new pull
  requests, and say when the update has landed.
- **Landing it through a pull request** starts a paid review by the old version once it is marked
  ready. With the maintainer's go, `gh workflow disable WORKFLOW_FILE` stops that; enable it again
  after the merge.
- **Keep the old credential** until the new review has finished once, then remove it if no other
  job uses it.
- **Keep the copies in step.** A fix made in an installed copy belongs in this skill's template too,
  and the other way round. Say which copies you changed.
