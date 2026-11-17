# Stages and the pipeline

Read this when deciding which stage a test belongs to, setting up or changing the pipeline, or
when a test would cost money.

## The idea

Cheap checks run often and dear ones rarely. A check that fails in ten seconds on a push saves
the ten minutes of a pull-request run, and a pull-request run saves a night. So every test has
one stage, and the stage is decided by two questions: what does the test touch, and what does
it cost?

## The stages

### Unit: every push

- **Holds**: the type check, the linter, and the small tests in `tests/unit/`.
- **May touch**: one process. No network, no database, no files beyond a temporary folder.
- **Budget**: a couple of minutes for the whole stage. If it grows past that, a test is in the
  wrong stage.
- **Examples**: a parsing rule, a scoring formula, the logic of a pipeline stage on a fixture
  of ten rows, a contract's validator on valid and invalid examples.

### Integration and deployment: every pull request

Runs the unit stage first, then:

- **Integration** (`tests/integration/`): one part run through its real entry point, with its
  real local database or files, and fakes in place of outside services. Also the contracts
  between parts: both sides tested against one shared set of valid and invalid examples. Also
  reruns: a stage run twice, and once after an interruption, ends in one state and makes one
  paid call (counted on the fake).
- **Deployment** (`tests/deployment/`): would this change deploy and start? Every app builds.
  All migrations apply from empty to a disposable database of the production engine. The app
  starts and answers its health check. Access rules refuse what they should (the `frontend`
  skill has that test).
- **May touch**: one machine. Nothing hosted, nothing paid.
- **Budget**: about ten minutes.

### Data, ML and end to end: nightly

Runs against `main`, in a test environment, never against production.

- **Data** (`tests/data/`): real data checked against its written expectations; the known-case
  set pushed through the real pipeline.
- **ML** (`tests/ml/`): model behaviour tests, the split and leakage check, the cheap training
  checks on a tiny sample, evaluation sets for prompts and models.
- **End to end** (`tests/e2e/`): one thin run per main path through the whole system, on a
  tiny input. For a web app, the main journeys in a browser.
- **May touch**: the test environment, a CPU machine, recorded or fake replies for paid
  services.
- The free part starts by itself. The paid part waits (below).

A test from this stage can also be run by hand before the event it protects: the training
checks before a training run, the evaluation set before a prompt change is merged.

## Tests that cost money

**What counts as cost**: anything billed per use beyond the pipeline's own machine. A GPU
host, a paid model or API call, a paid outside service.

- **A paid test is marked as paid** and is left out of every automatic run by default.
- **Automatic stages hold no credentials for paid services**, and outside paid calls are
  answered by a fake or a recorded reply. A paid test that someone forgot to mark then fails
  instead of spending.
- **The paid run says what it will do before it does it**: which tests, and an estimate of the
  cost. It starts only when the owner approves that run. One approval covers one run.
- **Each paid test carries its own cap in code**: the most items it will send, the most it
  will spend.
- **The free checks come first.** A paid training or evaluation run starts only after the
  cheap checks for the same code have passed.
- **Not approved means skipped**, and the report says skipped. It never reads as passed.

## The pipeline files

The pipeline is described in its own folder, one file per stage. These files contain no test
logic. Each one only says when it runs and which stage commands it calls, so the same commands
work on a laptop.

```
.github/workflows/
├── push.yml             every push: the unit stage
├── pull-request.yml     every pull request: unit, then integration and deployment
├── nightly.yml          on a schedule, against main: the free data, ML and end-to-end tests
└── nightly-paid.yml     the paid tests; started only by the owner
```

| Command | Runs |
| --- | --- |
| `test:unit` | type check, lint, `tests/unit/` |
| `test:integration` | `tests/integration/` |
| `test:deployment` | `tests/deployment/` |
| `test:data`, `test:ml`, `test:e2e` | the free tests in that folder |
| the same with a paid switch | the paid tests in that folder |

The command names are examples. What matters is one command per stage and one folder per
command.

**How the approval works on GitHub.** GitHub can hold a job until a named person approves it
(an environment with required reviewers), but on the Free, Pro and Team plans that is offered
only for public repositories. For a private repository the simple form is: the paid workflow
has no schedule and is started by hand, the credentials for paid services are attached only to
it, and the nightly report lists the paid tests that are waiting with their estimated cost.

## Reports

Every run says what ran, what failed and what was skipped. The nightly result goes to the
owner. A stage that ran nothing does not report success.
