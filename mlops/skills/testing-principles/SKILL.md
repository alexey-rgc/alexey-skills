---
name: testing-principles
description: >-
  How to test and how to prove a change works. Use whenever tests are
  written, changed, run or reported: adding a test for new code or a bug fix, deciding what
  deserves a test, laying out a tests folder, setting up or changing the CI pipeline and what
  runs on a push, on a pull request and in the nightly test, testing a pipeline stage, a data set, a
  trained model, a prompt or an LLM step, building an evaluation set, checking a training and
  test split, writing a boundary check (who may import what, the one door to a database or a
  paid service, a contract between parts, access rules), and before any test that costs money
  (a GPU host, paid model calls) is run. Also
  use when a test fails and the tempting move is to change the test. Not for choosing test
  tools (that is tech-stack).
---

# Testing

This is a way of approaching tests. It is guidance with reasons, not a rulebook. Use
judgement. When the situation calls for something else, do that and say why in one line.

**The owner**, throughout this skill, is the person who actively maintains and works on the
project. They approve what it spends.

Where a project already has its own test layout or pipeline, use it. What follows is for
projects that have none, and for judging whether an existing one does its job.

## What matters most

**1. Prioritise testing parts of a system that would incur a cost if the part broke.** Money spent, a client delivery,
data that feeds labels or training, who may see what. Leave untested, and say so, what is cheap
to see break: throwaway probes, thin glue, a library's own behaviour, anything the type checker
already holds. Every test has to be read, run and kept true. An agent can write a hundred tests
in a minute and the owner cannot read them, so a few tests that each guard something real beat
a large suite.

**2. Most tests are small.** One process, no network, no disk. Move the logic worth testing
into code that can be tested that way. Small tests run in seconds, so they can run on every
push. Say what a test may touch (memory only, the test database, a paid service) instead of
arguing over "unit" and "integration": what it touches decides how fast and how reliable it
is, and which stage it runs in.

**3. Every test written needs to fail at least once.** A green test only shows that it ran. Write test and
code in either order, in small steps, and see each new test fail for the reason it exists:
take the change out, watch it go red, put it back, watch it go green. A bug fix starts with a
test that reproduces the bug, and the test stays.

**4. The right answer comes from outside the code under test.** Work the expected value out by
hand, take it from the specification, or compute it with a simpler reference. Output pasted
back in as the expectation certifies whatever the code does. Where no exact answer exists,
assert something that must hold for every input: a round trip returns the input, a rerun
changes nothing.

**5. A failing test is information.** Do not edit, loosen, skip or delete a test to get a pass.
The test is the only thing that could contradict the change. In a refactor, a test that has to
change to stay green means behaviour changed, and that goes to the owner.

**6. "Is the code correct" and "is the model good" are two questions.** Code checks pass or
fail and can block a change. Model quality is a number beside a baseline, and how good is
good enough is the owner's call, made once as a floor when the method is adopted. Report them apart. A model the project trains is checked
where it is made: in its build, on staging (`architecture-design`, the ML reference). The
tests here prove the code around a model.

**7. Nothing that costs money runs without the owner's approval.** Booting a GPU host, calling
a paid model, any service billed per use. The approval may be given once for a kind of run:
a build spends under the cap the owner set when its method was adopted. Whatever is free, or runs on the pipeline's own
machine, runs automatically.

When you sit down to write a test, [references/examples.md](references/examples.md) shows the
shapes these points take. They are outlines to adapt, not code to copy.

## Stages: what runs when

Tests run in stages, cheapest first. A test's stage follows from what it touches and what it
costs, not from its subject.

| Stage | Runs | Where | Holds | May touch | Starts |
| --- | --- | --- | --- | --- | --- |
| **Unit** | Every push | Anywhere: a laptop, the pipeline | Type check, lint, and the small tests | One process. No network, no disk | Automatically |
| **Integration and deployment** | Every pull request | The pipeline only | One part through its real entry point; the migrations applied; the deployed change starting and answering; one run through the whole system | The pull request's own test database and preview. Fakes for paid services | Automatically |
| **Data, ML and end to end** (the nightly test) | On demand | The pipeline only, on a hosted machine | The pipeline over the mock data, the known-case set, model behaviour on the mock models, the split, one thin run per main path | The pull request's own test database and preview. Fakes for paid services | By hand, on a pull request |
| **The same, paid** | On demand | The pipeline only | Anything that boots a GPU host or makes paid calls, to prove the paid path works | Real paid services | By hand, by the owner, after the run's tests and a cost estimate are announced |

**The test environment** is the preview environment: a hosted database and hosted storage
for each pull request, used only by its tests and its preview. It holds mock data and mock
models, never real client data, and it is not production, staging or anyone's development
database. Every stage after unit runs against it, from the pipeline. These tests are not run
against a local database or local files, and a pass on a laptop does not count for them.

- A pull request also runs the unit stage.
- **A merge authorizes deployment under the project’s PR policy.** They must pass,
  on a branch that is up to date with the main branch, before the merge.
- **The nightly test keeps its name and has no schedule.** The person or agent doing the
  work starts it on a pull request, before merging a big change, which is what `architecture-design` sizes as
  architecture work. An ordinary change does not wait for it.
- Each stage is one command. No laptop holds the test environment's credentials, so the
  stages after unit are run by pushing and reading the pipeline's result.
- A paid test that was not approved is reported as skipped, never as passed.
- The stages, the cost rule and the pipeline files are in
  [references/stages-and-pipeline.md](references/stages-and-pipeline.md).

## One more way to catch errors: an AI review

Apart from the tests and the CI/CD pipeline, an AI agent can review each open pull request. It
reads the change and the code the change affects, and comments on what looks wrong. It is a
good way to avoid blunders, because it can catch a mistake nobody wrote a test for.

It is not foolproof: it can miss a real bug or report a false one. So it comes on top of the
stages above and replaces none of them. A clean review does not prove that a change works, and
a finding is checked against the code before it is acted on. Each review is paid, so it keeps
to a cap the owner has approved (point 7).

## Where tests live

One folder per kind of test, so a stage picks its tests by folder and nothing else. The
pipeline's own files sit apart from the tests and only call the stage commands.

```
.github/workflows/     the pipeline: one file per stage
tests/
├── unit/              small tests
├── integration/       one part against the test database and storage
├── deployment/        migrations applied, the deployed change starts and answers, one run
│                      through the whole system
├── data/              the pipeline over the mock data, the known-case run
├── ml/                model behaviour, the split, training checks, evaluation sets
├── e2e/               one thin run per main path
├── fixtures/          small hand-made inputs for unit tests
├── known-cases/       versioned cases with agreed answers
├── seed/              the mock data and mock models the test environment is filled with
└── support/           fakes and helpers
```

The full layout, the monorepo form and what belongs in each folder are in
[references/test-layout.md](references/test-layout.md).

## Where agents go wrong here

- **Changing the test to make it pass**, or loosening a tolerance until it does (point 5).
- **Tests that guard nothing**: one per function, asserting what the code already returns.
- **A slow or networked test in the unit folder.** It slows every push, and then the unit
  stage stops being run.
- **Running a paid test "just to check".** It waits for the owner like any other spend.
- **Calling something tested because it passed against a local database.** After the unit
  stage, only a pipeline run against the test environment counts.
- **Pointing a test at production or staging**, or putting real client data in the test
  environment.
- **Reporting a model score as a pass.** A score passes only against a floor the owner set
  (point 6). Without one it is a number to report.
- **Calling a data or ML test anything that mentions data.** Stage logic on a ten-row fixture
  is a unit test. A data test runs the pipeline over the whole mock data set, and an ML test
  runs a model.
- **Taking a test for a verdict on a trained model.** Tests run on mock models, or prove that
  the paid path works. Whether a model the project trained is good is decided by its build's
  checks.
- **Holding an experiment to these rules.** An experiment needs no tests. What it owes
  instead (a baseline, seeds, a split check) is in `architecture-design`'s experiments
  reference.

## Reference files

Read only what the task in front of you needs.

| File | Read it when |
| --- | --- |
| [references/examples.md](references/examples.md) | You are about to write a new test. It shows the shapes a test can take, the files that hold agreed answers and the few pieces of configuration, all as outlines to adapt. |
| [references/writing-tests.md](references/writing-tests.md) | Writing or changing a test, fixing a bug, or changing code whose behaviour is not written down. |
| [references/stages-and-pipeline.md](references/stages-and-pipeline.md) | Deciding which stage a test belongs to, setting up or changing the pipeline, or a test would cost money. |
| [references/test-layout.md](references/test-layout.md) | Creating the tests folder, adding a new kind of test, or moving tests. |
| [references/data-and-ml.md](references/data-and-ml.md) | Testing a pipeline stage, a data set, a trained model, a prompt or an LLM step. |
| [references/boundary-checks.md](references/boundary-checks.md) | A boundary of the system needs a check: imports, the one door to a database or a paid service, the one path for a costly side effect, a contract between parts, or access rules. |

## Companion skills

- `tech-stack`: which test tools to use. This skill names a tool only as an example.
- `architecture-design`: which boundaries of a system deserve a check. How each is checked is
  in [references/boundary-checks.md](references/boundary-checks.md).
- `frontend`: the access rules of a web app and the test that proves their refusals.
- `functional-coding`: writing the code under test.
