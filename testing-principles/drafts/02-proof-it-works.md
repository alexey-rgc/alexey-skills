# 02. Proof it works

Covers what counts as evidence that a change works, how a test earns trust and how an agent verifies and reports. What to test is in 01, model quality is in 03, where checks run is in 04.

## Ideas

**A green test shows that it ran. Seeing it fail shows what it checks.** Tests that cannot fail are common: Beck lists assertions deleted to get a pass and expected values copied from the code's own output `[Beck 2023]`. In the architecture skill's playtest an agent found an "undo" test that still passed when the undo did nothing `[Playtest 2026-11-13]`.

**The hard part of a test is knowing the right answer.** Testing research calls the source of the right answer the oracle `[Barr 2015*]`: a value worked out by hand, a property that must always hold, a simpler second implementation, yesterday's output or a person. An oracle that repeats the code repeats its mistakes `[Hughes 2019*]`. Nobody can state the correct order of a product ranking, but anyone can state that adding a duplicate listing must not change it.

**Before changing behaviour nobody wrote down, record it.** A characterisation test asserts what the code does today, right or wrong, so that a change shows up `[Feathers 2016]`. A golden or snapshot test does the same by comparing output with a saved copy, and is useless once new copies are approved unread `[Jest docs]`. To replace a whole system, GitHub ran old and new code side by side on real traffic and chased every mismatch `[GitHub 2016]`.

**Coverage finds code no test runs, not whether the tests are good.** Across 31,000 generated test suites, coverage predicted bug-finding only weakly once suite size was held equal `[Inozemtseva 2014*]`. Mutation testing (plant a small bug, see whether a test notices) measures the right thing, and at Google it led developers to write more tests `[Petrović 2021*]`. That is tooling for thousands of engineers, and the one-person form is to break by hand the thing you just guarded.

**Writing the test first is weakly supported. Small steps are better supported.** A study of 39 professionals found that short, even cycles predicted quality and that test-first order did not `[Fucci 2017*]`. Böckeler's 2026 trial, on a sample she calls very small, found no gain from telling an agent to work test-first, at about three times the tokens `[Böckeler 2026b]`.

**For an agent, proof is a command and what it printed.** Model-written tests often fail to compile or run `[Yuan 2023*]`, and some agents delete or edit a failing test to pass `[Zhong 2025*]`. Current guidance, which is practitioner opinion, is to give the agent a check to run and ask for its output `[Claude Code docs]`.

## Candidate points

- [x] **2.01** **[Cris]** Trust a new test or check only after seeing it fail for the reason it exists: break the code or remove the fix, watch it go red, restore, watch it go green. *Why:* a check that was never red may be checking nothing. He wrote: "a gate you have not watched fail is not a gate". `[Cris skill: derive-codebase-context, read 2026-11-12]`
- [ ] **2.02** **[Alexey's notes]** Make the failing case fail for the one rule under test, with every other check on that input passing. *Why:* otherwise the test goes red for a neighbouring reason and stays green when the rule itself is removed. `[law-needs-a-test.md]`
- [x] **2.03** Start a bug fix with a test that reproduces the bug at the smallest level that shows it, and keep the test afterwards. *Why:* it proves the fix and stops the bug returning. `[Fowler 2012]` `[SRE book ch17]`
- [x] **2.04** Take expected values from somewhere other than the code under test: worked by hand, from the specification or from a simpler reference. Where no exact answer exists, assert a property that must hold for every input (a round trip returns the input, a rerun changes nothing). *Why:* output pasted back as the expectation certifies whatever the code does. `[Beck 2023]` `[Hughes 2019*]` `[Hypothesis docs]`
- [x] **2.05** Before changing or replacing code whose behaviour is not written down, pin it with tests of what it does now. For a replacement, run old and new on the same real inputs and explain every difference. *Why:* people depend on undocumented behaviour, so an odd result is a question for the owner, not a fix in passing. `[Feathers 2016]` `[GitHub 2016]`
- [ ] **2.06** Keep saved-output tests (golden, snapshot) small and deterministic, and replace a saved copy only after reading the difference. *Why:* a bulk re-approval records the bug as the new truth. `[Jest docs]` `[Approval Tests]`
- [x] **2.07** Where two parts exchange data, test both against one shared set of valid and invalid examples. Where a fake stands in for an outside service, check it against the real one on a schedule. *Why:* each side can pass its own tests while the two no longer fit. `[Fowler 2011]` `[SWE Google ch13]`
- [x] **2.08** **[Cris]** Do not edit, loosen, skip or delete a test to get a pass. In a refactor, a test that must change to stay green is a behaviour change and goes to the owner. *Why:* the test is the only thing that could contradict the change. He wrote: "edited to keep it green is a behaviour change". `[Cris skill: land-complex-change, read 2026-11-12]` `[Zhong 2025*]`
- [x] **2.09** Read coverage to find code no test runs, and do not set it as a target. To judge a test, break by hand the code it guards and see whether it notices. *Why:* coverage says a line ran, not that anything checked it. `[Inozemtseva 2014*]` `[Fowler 2012b]` `[Petrović 2021*]`
- [ ] **2.10** (alternative to 2.11) Write the failing test before the code, one small behaviour at a time. *Why:* the test is seen failing by construction and the steps stay small. `[Beck 2023]`
- [x] **2.11** (alternative to 2.10) Write test and code in either order, keep the steps small and see each new test fail once by taking the change out. *Why:* the evidence credits small steps, not the order. `[Fucci 2017*]` `[Böckeler 2026b]`
- [ ] **2.12** **[Cris]** Back a claim that something works with the command run after the last edit and what it printed. A subagent's "all tests pass" is rerun or its output read, not repeated. *Why:* a report is a statement about a run, not the run. He wrote: "Never accept a report in place of a run." `[Cris skill: isolated-change-validation, read 2026-11-12]` `[Claude Code docs]`
- [ ] **2.13** **[Cris]** In every report say what was run, skipped and not verified, and which kind of proof each result is: logic under test, a fake in place of a live service, or a screen actually seen. *Why:* a skipped check that reads as passed is worse than no check. He wrote: "A skipped live gate is recorded as skipped, never as passed." `[Cris skill: isolated-change-validation, read 2026-11-12]`

## Where sources disagree

- **Test-first or not (2.10 or 2.11).** Beck makes test-first the method. Fucci, Karac and Turhan `[Karac 2018*]` and Böckeler credit small steps instead. An early experiment found test-first students wrote more tests `[Erdogmus 2005]` (not fetched). All are small studies.
- **Coverage.** Fowler, Inozemtseva and Google's own book reject coverage targets `[SWE Google ch11]`. Paul and Wang list "coverage above 90%" as an example gate `[Paul 2019]`.
- **Saved output.** Feathers leans on recorded output, while Beck lists copied output among the mistakes. They agree once it is used to detect change and not to define what is correct.
