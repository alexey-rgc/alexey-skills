# 01. What to test

Covers what tests are for, which behaviour deserves one, how the levels balance and what makes a test good. How to trust a test is in 02, data and models are in 03, structural checks and environments are in 04.

## Ideas

**A test exists so that code can be changed without fear.** The aim is confidence that the thing works, not a count of tests or a coverage figure `[Dodds]`. Fowler's two signs of enough testing are that few bugs reach production and that nobody hesitates to change code `[Fowler 2012b]`. Every test also costs something: it has to be read, run and kept true.

**The names "unit" and "integration" hide the question that matters: what may this test touch?** The names have never had one meaning, and much of the argument about test "shapes" is people using them differently `[Fowler 2021]`. Google sorts tests by size instead: small (one process, no network or disk), medium (one machine) and large (several machines) `[SWE Google ch11]`. What a test touches decides its speed and reliability, so that is the thing to state.

**Many small tests, and a thin layer that proves the parts connect.** The classic advice is a pyramid: mostly small tests and few broad ones, because broad tests are slow, break for unrelated reasons and point badly at the cause `[Fowler 2012]`. Others put the weight on tests of one whole part with its real database, because in small services the bugs sit where pieces meet `[Dodds]` `[Spotify 2018]`. For a five-stage product pipeline both give a similar picture: stage logic tested small, each stage run against a local database, one tiny order pushed through the whole chain.

**Test through the door a caller uses and check what comes out.** Tests that call the public interface and assert on results survive a refactor. Tests that reach into internals, or check which calls were made, break on harmless changes `[SWE Google ch12]`. The same holds for screens: the closer a test is to how a person uses the page, the more it tells you `[Testing Library]`.

**Use the real dependency when it is fast and deterministic.** A test double is anything standing in for a real dependency. A fake is a working lightweight version (an in-memory store), a stub returns canned answers, a mock checks which calls were made `[Fowler 2007]`. Each step away from the real thing loses fidelity `[SWE Google ch13]`.

**With agents, writing tests is cheap and reading them is not.** This is my synthesis, not a finding. An agent asked to add tests produces many, and a reviewer asked to find gaps always finds some `[Claude Code docs]`. The scarce thing is the owner's attention, so a few tests that each guard something real beat a large suite.

## Candidate points

- [ ] **1.01** Give a test to behaviour that would cost something if it broke unnoticed: money spent, a client delivery, data that feeds labels or training, who may see what. *Why:* "would I mind if this broke?" picks tests better than a coverage figure does. `[SWE Google ch11]` `[SRE book ch17]`
- [ ] **1.02** Leave untested, and say so, what is cheap to see break: throwaway probes, thin glue, a library's own behaviour, anything the type checker already holds. *Why:* returns fall off quickly and every test is upkeep. `[Dodds]` `[Fowler 2012b]`
- [ ] **1.03** Describe a test by what it may touch (memory only, a local database, the network), not by "unit" or "integration". *Why:* the names mean different things to different people, and what a test touches decides how fast and reliable it is. `[Fowler 2021]` `[SWE Google ch11]`
- [ ] **1.04** (alternative to 1.05) Keep most tests small (one process, no network, no disk) and move logic worth testing into code that can be tested that way. *Why:* small tests run in seconds, so they get run on every change. `[Fowler 2012]` `[SWE Google ch11]`
- [ ] **1.05** (alternative to 1.04) Put most tests at the level of one part, run through its real entry point with its real local database or files. *Why:* in small services and pipelines most bugs are in how pieces connect, and these tests survive a rewrite of the inside. `[Dodds]` `[Spotify 2018]`
- [ ] **1.06** Keep whole-system tests to a handful: one thin run per main path, on a tiny input. *Why:* they are the slowest, the first to break for unrelated reasons and the worst at pointing to the cause. `[Fowler 2012]` `[SWE Google ch11]`
- [ ] **1.07** Call the code the way its callers do, without reaching into private functions or internal state. *Why:* such a test fails only when behaviour changes, so a refactor leaves it alone. `[SWE Google ch12]` `[Beck 2019]`
- [ ] **1.08** Assert on the result or the stored state, not on which internal calls happened, unless the call is the behaviour (a message sent, a paid request made). *Why:* call-order tests break on harmless edits and can pass while the result is wrong. `[SWE Google ch12]` `[Fowler 2007]`
- [ ] **1.09** **[Cris]** Where code is meant to trigger an effect, assert that the effect happened, not that nothing was thrown. *Why:* "no error" is also what code that does nothing produces. He wrote: "Assert the inner call fired, not that the wrapper stayed quiet." `[Cris skill: land-complex-change, read 2026-11-12]`
- [ ] **1.10** Pick a dependency for a test in this order: the real one if it is fast and deterministic, then a fake, then a stub for a few calls and a mock last. *Why:* a suite built on mocks can pass while the real parts no longer fit. `[SWE Google ch13]` `[Fowler 2007]`
- [ ] **1.11** One behaviour per test, named for what should happen, with the input and the expected result visible in the test body and no loops or branches. *Why:* a failing test should say what broke without a debugging session. `[SWE Google ch12]` `[Beck 2019]`
- [ ] **1.12** **[RGC standard]** A web app gets a browser test for each of its few main journeys, signing in as a person would, and smaller screen tests find elements the way a user does (by label or text). *Why:* only this level shows that the pieces work together in a browser. `[RGC TEST-002]` `[Testing Library]`

## Where sources disagree

- **Pyramid or part-level tests (1.04 or 1.05).** Fowler and Google favour mostly small tests, Dodds and Spotify mostly part-level ones. Fowler argues the gap is largely one of definitions `[Fowler 2021]`. Google's rough 80/15/5 split comes from a very large codebase.
- **Real collaborators or mocks (1.08, 1.10).** Fowler and Google lean to real objects and fakes. The "mockist" school replaces every collaborator to keep failures local; Fowler presents it fairly and does not adopt it `[Fowler 2007]`.
- **How much to test.** Google's rule is to test everything you would not want broken. Dodds says to stop well before full coverage. Point 1.01 takes the first as the question and 1.02 the second as the limit.
- **1.09 beside 1.08.** Cris's point asserts on a call, which Google's chapter advises against in general. They meet where the call is the behaviour.
