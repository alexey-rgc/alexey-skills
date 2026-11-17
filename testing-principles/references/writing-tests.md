# Writing and trusting tests

Read this when writing or changing a test, fixing a bug, or changing code whose behaviour is
not written down.

## What deserves a test

- **Test behaviour that would cost something if it broke unnoticed** `[1.01]`: money spent, a
  client delivery, data that feeds labels or training, who may see what. "Would I mind if this
  broke?" picks tests better than a coverage figure does.
- **Leave untested, and say so, what is cheap to see break** `[1.02]`: throwaway probes, thin
  glue, a library's own behaviour, anything the type checker already holds. Returns fall off
  quickly and every test is upkeep.

## Small by default

- **Describe a test by what it may touch** `[1.03]`: memory only, the test database, a
  paid service. "Unit" and "integration" mean different things to different people. What a test
  touches decides how fast and how reliable it is, and that decides its stage.
- **Keep most tests small** `[1.04]`: one process, no network, no disk. Move logic worth
  testing into code that can be tested that way. Where a rule is tangled up with a database
  call, pull the rule into a plain function and test the function.

## Trusting a test

- **See it fail for the reason it exists** `[2.01]`. Break the code or take the fix out, watch
  the test go red, restore, watch it go green. A check that was never red may be checking
  nothing.
- **Either order, small steps** `[2.11]`. Write the test before or after the code. Keep each
  step small and see each new test fail once by taking the change out. The evidence credits
  the small steps, not the order.
- **A bug fix starts with a test that reproduces the bug** `[2.03]`, at the smallest level that
  shows it. The test proves the fix and stays to stop the bug returning.

## Where the right answer comes from

- **From outside the code under test** `[2.04]`: worked out by hand, taken from the
  specification, or computed by a simpler reference. Output pasted back as the expectation
  certifies whatever the code does.
- **Where no exact answer exists, assert a property** that must hold for every input: a round
  trip returns the input, a rerun changes nothing, adding a duplicate does not change the
  ranking.

## Before changing existing behaviour

- **Pin it first** `[2.05]`. Before changing or replacing code whose behaviour nobody wrote
  down, write tests of what it does now, right or wrong, so the change shows up.
- **For a replacement, run old and new on the same real inputs** and explain every difference.
  People depend on undocumented behaviour, so an odd result is a question for the owner, not
  something to fix in passing.

## Between parts

- **Where two parts exchange data, test both against one shared set of valid and invalid
  examples** `[2.07]`. Each side can pass its own tests while the two no longer fit. The
  examples are plain files, so each side's check is a small test and runs on every push.
- **Where a fake stands in for an outside service, check the fake against the real one on a
  schedule.** A fake that has drifted from the service makes every test built on it
  meaningless. Where the real service is paid, that check is a paid test.

## When a test fails

- **Do not edit, loosen, skip or delete a test to get a pass** `[2.08]`. The test is the only
  thing that could contradict the change.
- **In a refactor, a test that must change to stay green is a behaviour change**, and it goes
  to the owner.
- A test that is wrong (it asserts something that was never intended) is also the owner's to
  rule on. Say what it asserts, why that looks wrong, and what you propose.

## Coverage

- **Read coverage to find code no test runs. Do not set it as a target** `[2.09]`. Coverage
  says a line ran, not that anything checked it.
- **To judge a test, break by hand the code it guards** and see whether the test notices.
