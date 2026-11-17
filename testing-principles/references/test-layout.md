# Test folder layout

Read this when creating the tests folder, adding a new kind of test or moving tests.

This is a starting point. Keep only the folders the project has tests for, and do not
restructure an existing repository to match it.

## The principle

**One folder per kind of test, and the folder is the selector.** A stage runs a folder. No
stage picks tests by name pattern or by reading the tests. A test in the wrong folder runs at
the wrong time, so moving a test between folders is how its stage is changed.

**The pipeline is kept apart from the tests.** `.github/workflows/` says when each stage runs.
`tests/` says what each stage checks. Neither holds the other's content.

## One app

```
<project>/
├── .github/workflows/
│   ├── push.yml
│   ├── pull-request.yml
│   ├── nightly.yml
│   └── nightly-paid.yml
├── src/
└── tests/
    ├── unit/              small tests: one process, no network, no disk
    ├── integration/       the app through its real entry point, local database or files
    │   └── contracts/     shared valid and invalid examples both sides are tested against
    ├── deployment/        build, migrations from empty, start-up, access refusals
    ├── data/              real data against written expectations; the known-case run
    ├── ml/                model behaviour, split and leakage, training checks, evaluation sets
    ├── e2e/               one thin run per main path
    ├── fixtures/          small hand-made inputs, a few rows each
    ├── known-cases/       versioned cases with agreed answers
    └── support/           fakes for outside services, recorded replies, helpers
```

## A monorepo

Small tests live beside the part they test. Everything that crosses parts lives at the root.

```
<project>/
├── .github/workflows/         as above
├── apps/web/tests/
│   ├── unit/
│   └── integration/
├── sidecars/pipeline/tests/
│   ├── unit/
│   └── integration/
├── packages/contracts/tests/
│   └── unit/
└── tests/                     what no single part owns
    ├── integration/contracts/
    ├── deployment/
    ├── data/
    ├── ml/
    ├── e2e/
    ├── fixtures/
    ├── known-cases/
    └── support/
```

Each part exposes the same stage commands (`test:unit`, `test:integration`), so the workspace
runs a stage across every part with one command.

## What goes where

| Folder | A test belongs here when | Stage |
| --- | --- | --- |
| `unit/` | It runs in one process and touches nothing outside it. This includes stage logic and data rules on a hand-made fixture. | Every push |
| `integration/` | It needs a real local database or real files, or checks that two parts agree. | Pull request |
| `deployment/` | It answers "would this build, migrate and start?" | Pull request |
| `data/` | It needs real data: a snapshot, a delivery, the known-case set run through the pipeline. | Nightly |
| `ml/` | It needs a real model, a real split, or a training or evaluation run. | Nightly |
| `e2e/` | It runs the whole system, or a browser against the running app. | Nightly |

A test of data-handling code on ten invented rows is a unit test. The folder follows what the
test touches, not what it is about.

## Supporting folders

- **`fixtures/`**: small inputs made by hand for a purpose, including the awkward ones (empty,
  duplicated, missing values, an unknown category).
- **`known-cases/`**: cases with answers a person agreed, kept under version control. Each
  real failure found later is added here. A change to an agreed answer is the owner's.
- **`support/`**: the fakes that stand in for outside services, recorded replies, and helpers
  shared by tests. No test logic.

## Paid tests

A paid test stays in the folder for its kind (`ml/`, `e2e/`) and carries a paid mark, for
example a `paid` marker in pytest or a `.paid.test.ts` file name. Default runs leave marked
tests out. The paid run selects only them.

## Names

A test file is named for the behaviour it guards, and a test for what should happen
(`test_rerun_makes_one_paid_call`), so a red line in the pipeline says what broke.
