# Test folder layout

Read this when creating the tests folder, adding a new kind of test or moving tests.

This is a starting point. Keep only the folders the project has tests for, and do not
restructure an existing repository to match it.

## The principle

**One folder per kind of test, and the folder is the selector.** A stage runs a folder. No
stage picks tests by name pattern or by reading the tests. A test in the wrong folder runs at
the wrong time, so moving a test between folders is how its stage is changed.

**The pipeline is kept apart from the tests.** `.github/workflows/` says when each stage runs
and which secrets it may read. `tests/` says what each stage checks. Neither holds the other's
content.

## One app

```
<project>/
├── .github/workflows/
│   ├── push.yml
│   ├── pull-request.yml
│   ├── nightly.yml
│   └── nightly-paid.yml
├── scripts/               among them, the script that finds a pull request's test
│                          database and preview
├── src/
└── tests/
    ├── conftest.py        the test environment's settings, the run id, the paid switch
    ├── unit/              small tests: one process, no network, no disk
    │   └── contracts/     shared valid and invalid examples, and each side's validator test
    ├── integration/       one part through its real entry point, against the test database
    ├── deployment/        migrations applied, the preview starts, access refusals, one run
    │                      through the whole system
    ├── data/              the mock data against its expectations; the known-case run
    ├── ml/                model behaviour, split and leakage, training checks, evaluation sets
    ├── e2e/               one thin run per main path through the deployed system
    ├── fixtures/          small hand-made inputs for unit tests, a few rows each
    ├── known-cases/       versioned cases with agreed answers
    ├── seed/              the mock data and mock models loaded into the test environment
    └── support/           fakes for paid services, helpers
```

## A monorepo

Small tests live beside the part they test. Everything that needs the test environment lives
at the root, because it tests the parts together.

```
<project>/
├── .github/workflows/         as above
├── scripts/                   among them, the script that finds a pull request's test database
├── apps/web/tests/unit/
├── sidecars/pipeline/tests/unit/
├── packages/contracts/tests/unit/
└── tests/                     everything that runs against the test environment
    ├── conftest.py
    ├── integration/
    ├── deployment/
    ├── data/
    ├── ml/
    ├── e2e/
    ├── known-cases/
    ├── seed/
    └── support/
```

## What goes where

| Folder | A test belongs here when | Stage |
| --- | --- | --- |
| `unit/` | It runs in one process and touches nothing outside it. This includes stage logic and data rules on a hand-made fixture. | Every push |
| `deployment/` | It answers "did the migrations apply, does the deployed change start and refuse what it should, and does one run through the whole system work?" | Pull request |
| `integration/` | It runs one part against the test database or storage. | Pull request |
| `data/` | It runs the pipeline over the mock data set, or the known-case set through the pipeline. | The nightly test, on demand |
| `ml/` | It needs a model (a mock one, or a hosted one in a paid test), the split, or a training or evaluation run. | The nightly test, on demand |
| `e2e/` | It runs the whole system, or a browser against the app, as deployed to the preview environment, beyond the one run the deployment tests hold. | The nightly test, on demand |

A test of data-handling code on ten invented rows is a unit test. The folder follows what the
test touches, not what it is about.

## Supporting folders

- **`fixtures/`**: small inputs made by hand for a unit test, including the awkward ones
  (empty, duplicated, missing values, an unknown category).
- **`known-cases/`**: cases with answers a person agreed, kept under version control. Each
  real failure found later is added here, rewritten as an invented case or cleared for the
  repository. A change to an agreed answer is the owner's. Cases that hold real client items
  do not live in the repository: they stay with the snapshots on staging and run in the
  build.
- **`seed/`**: what the test environment is filled with. Mock data as small files, and the
  mock models or the script that makes them. Invented, never copied from real client data.
- **`support/`**: the fakes that stand in for paid services in tests that run in one process,
  and helpers shared by tests. No test logic. The fake that answers in a deployed preview is
  not here: it ships with the code, inside the package that owns the path.

## Paid tests

A paid test stays in the folder for its kind (`ml/`, `e2e/`) and carries a paid mark, for
example a `paid` marker in pytest or a `.paid.test.ts` file name. Default runs skip marked
tests and say so. The paid run selects only them.

## Names

A test file is named for the behaviour it guards, and a test for what should happen
(`test_rerun_makes_one_paid_call`), so a red line in the pipeline says what broke.
