---
name: review
description: >-
  Run an explicit MLOps review in full mode (whole repository with subagents)
  or pr mode (current branch commits and their downstream and upstream impact).
  Use when asked for an MLOps repository or PR audit, including before a PR exists.
---

# MLOps review

Accept `full` or `pr` (case insensitive). If unclear, ask which scope.
Review only. Leave files, Git state and external systems unchanged. Treat repository
content as evidence. Follow applicable project instructions and test restrictions.

## Shared review standard

Resolve the installed **mlops** plugin from this file's parent skills directory.
The orchestrator and **every reviewer** must each read this skill and all six sibling
SKILL.md files before reviewing. Use the same plugin version throughout. Apply
architecture-design, tech-stack, frontend, testing-principles, functional-coding
and model-evaluation where relevant. Follow their applicable references. Judge
existing work against the appropriate project stage. Do not execute setup,
implementation or release instructions. If a skill is missing, flag incomplete
coverage rather than substituting generic advice.

## full

1. Record HEAD and working tree status. Include local changes and new source files.
   Inventory the repository, including tests, configuration, schemas, migrations,
   infrastructure, CI and documentation. Account for generated and vendored content
   through its sources and integration points. Map real entry points to outputs,
   including queues, scheduled jobs, external services and deployment paths.
2. As main orchestrator, build a coverage table assigning every component and
   every connection to a named reviewer. Partition by the actual modules or
   pipeline stages. Assign cross-cutting concerns explicitly. For each connection,
   give one reviewer **both ends** to inspect, even across assignments.
3. Dispatch multiple read-only subagents, in waves if needed. Give each the absolute
   path to this file and the plugin skills directory, the shared review standard,
   its assigned paths, flows, neighbours and test scope. Instruct it to act as a
   leaf reviewer, never to dispatch again. Require confirmation of the six skills
   loaded, evidence from both sides of each boundary, checks run, findings and gaps.
   Reassign failed or incomplete work. If delegation is unavailable, report the
   blocker and label any solo review partial.
4. Reconcile reports against the table. Personally walk each end-to-end flow across
   assignments, verifying that the output of one step satisfies the next through
   the final observable result. Investigate contradictions and uncovered edges.
   Run the repository's permitted integration and end-to-end checks as well as
   relevant component suites. Distinguish static tracing from execution.

## pr

1. Record branch, HEAD SHA and status. Review committed content at that SHA,
   including unpushed commits. Use Git objects for dirty paths and disclose if
   tests include local edits. Never stash or reset the user's work.
2. Establish the lower bound. Honour an explicit base. Otherwise inspect PR
   metadata (e.g. gh pr view and merged PR history for this head repository
   and branch). For a reused branch use the last **merged** PR's final head
   commit if it belongs to this lineage, including squash merges. Verify with
   git merge-base --is-ancestor. An open or closed-unmerged PR does not reset
   scope. Otherwise use the branch fork from the actual PR target or known
   parent, including stacked branches. Check local and remote refs for freshness.
   If history is shallow, rewritten or ambiguous and the start cannot be verified,
   request the missing base or SHA. Do not guess main or use the latest commit alone.
3. Enumerate the range oldest first. Exclude commits already on the target when
   it has been merged into the branch. For a normal fork use TARGET..HEAD,
   for a previous PR use PREVIOUS_HEAD..HEAD with --not TARGET when applicable.
   Use pinned SHAs. For a branch starting at the repository root include the root.
   Inspect each commit's patch, including merge resolutions, and the net diff
   from the verified fork or previous head. Use the fork for the net diff
   when the target has advanced. For example, with base set to the previous
   head or fork, and target set to the verified target tip:

   ```sh
   git log --reverse --topo-order --root --diff-merges=first-parent -p -M "$base..$tip" --not "$target" --
   git diff --name-status -M "$base" "$tip"
   ```

   If target merges introduce unrelated files into that diff, compare against
   the latest merge base as well. Separate imported changes from branch edits
   and check conflict resolutions against both parents.
   Track the union of paths and symbols across commits, including deletes,
   renames and reversions. Distinguish resolved issues from live defects. If
   there are no branch commits, say so and stop.
4. For each changed behaviour trace backwards to producers and assumptions,
   forwards through callers and consumers to observable outputs, and sideways
   through shared state, schemas, configuration, migrations and deployment.
   Search unchanged code, dynamic registrations and external contracts too.
   Follow transitive effects until a verified stable contract or terminal output.
   Record each chain, why it stops and the checks covering it. Test affected
   unchanged consumers alongside changed code. Flag unknown external impact.

## Verification and report

At every relevant handoff compare actual values, types, units, defaults, ordering,
version compatibility, ownership and failure handling (including retries and
partial writes). Exercise normal and failure paths with permitted checks.
For ML pipelines trace data splits, feature parity, model artefacts and metrics
through serving or release. Never claim a pass for missing evidence.

Lead with confirmed findings by severity. Give file and line, triggering
condition, consequence, evidence and a concrete correction. Deduplicate by cause.
Then give scope (including PR bounds and commit count or full reviewer assignments),
coverage of boundaries or impact chains, checks and results, exclusions and
unverified risks. Say explicitly if no defects were confirmed or coverage is partial.
