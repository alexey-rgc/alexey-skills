# testing-principles drafts: how to review

Review material for the `testing-principles` skill, written 2026-11-17. Four topic files hold 50 candidate points. Nothing here is the skill itself.

## How to review

1. Read a file's "Ideas" first. They define the terms the points use.
2. Tick the points to keep. Annotate any point that is unclear or too narrow.
3. Where two points are marked as alternatives, tick one.
4. Answer the open questions below.

## Legend

- `- [ ] **2.04**` is a candidate point: a position with its reason, guidance, not a rule.
- `**[Cris]**` comes from Cris's documents (his skills and his repositories' agent files) in `_sources/chris-guidance.md`, with an exact fragment after "He wrote". None is his direct word to you and each was written for one repository, so the point states the general idea.
- `**[Alexey's notes]**` comes from your files in `/Users/alexey/Coding/memory/`.
- `**[RGC standard]**` comes from the RGC engineering standard's checklist. Its items name tools, which is `tech-stack`'s job, so only the idea is kept. Where it overlaps Cris's repository rules it agrees, except on where checks run (4.12 or 4.13).
- No mark: from the literature, or my synthesis where the text says so.
- `[Fowler 2012]` resolves in `sources.md`. A `*` after the year means I read only an abstract or a secondary page. `(not fetched)` means cited from my own knowledge.

## The files

- `01-what-to-test.md` (12 points): what deserves a test, levels, interfaces, test doubles.
- `02-proof-it-works.md` (13 points): seeing a test fail, right answers, pinning old behaviour, coverage, test-first, agent reports.
- `03-data-and-ml.md` (12 points): data checks, stage and rerun tests, known cases, model behaviour, LLM evaluation, leakage.
- `04-checks-and-environments.md` (13 points): structural checks, access and migration tests, environments, fakes, flaky tests, where checks run.
- `sources.md`: every cited source with its reading status.

## Open questions

1. **Where do most tests sit: 1.04 (small) or 1.05 (one part with its real database)?**
2. **Test-first: 2.10 or 2.11?** The installed `superpowers:test-driven-development` makes test-first absolute and says to delete code written before its test. 2.10 overlaps it, 2.11 conflicts with it. Which governs?
3. **Verification.** `superpowers:verification-before-completion` already demands a fresh run before any claim, so 2.12 repeats it; 2.01 and 2.13 go further. Defer to it or restate it?
4. **Local hook or hosted pipeline: 4.12 or 4.13?** `tech-stack` already says checks run on every pull request, so ticking 4.12 would contradict it.
5. **May a judge model block a change (3.12), or only inform?**
6. **A test log.** Cris's report repositories log every test run with an evidence folder. I left that out as ceremony for one person. Do you want it?
7. **How far do Cris's repository rules reach?** 4.07 to 4.09 and 4.11 generalise rules he wrote for his own repositories.
8. **Does file 03 belong in this skill**, or beside the ML reference in `architecture-design`?

## Not covered

- Performance and load tests, security testing, accessibility and visual regression tests, monitoring in production, tests of agent skills themselves. Interface tests get one point.
- This machine has no PDF reader, so most papers were read as abstracts or through secondary pages. Two are not fetched (Erdogmus 2005, Luo 2014). Four Google Testing Blog posts returned only reader comments and are not cited.
- Web pages were read through a tool that returns a digest, so they are paraphrased, never quoted.
- Much of the evidence comes from very large companies, and the writing about agents is recent opinion.
- Two pages carried text addressed to automated readers (Supabase's testing page, Claude Code's documentation), which I ignored.
