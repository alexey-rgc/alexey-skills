# Stages and the pipeline

Read this when deciding which stage a test belongs to, setting up or changing the pipeline, or
when a test would cost money.

## The idea

Cheap checks run often and dear ones rarely. A check that fails in ten seconds on a push saves
the ten minutes of a pull-request run, and a pull-request run saves a night. So every test has
one stage, and the stage is decided by two questions: what does the test touch, and what does
it cost?

## The test environment

Every stage after unit runs against one hosted environment set aside for tests.

- **What it is**: the preview environment. A hosted database and hosted storage of the same
  kind as production, used only by tests and by the previews of pull requests. It is not
  production, not staging and not a development database. No test points at those.
- **What it holds**: mock data and mock models. Mock data is invented, small and shaped like
  the real thing. A mock model is a tiny model with the real one's interface. No real client
  data goes in.
- **How it is filled**: from the repository, by one script, from `tests/seed/`. The script can
  rebuild the whole environment from nothing, so nobody edits it by hand.
- **Who reaches it**: the pipeline, and the preview deployment of each pull request. Its
  credentials live in the pipeline's secrets and in the hosting platforms' preview settings,
  and nowhere else. Laptops keep pointing at their own local stack for development, and no
  laptop points at the test environment.
- **Shared, so runs take turns**: one pipeline run uses it at a time. Each run also writes
  under its own run id and reads only that, so a leftover row from an earlier run cannot make
  a test pass or fail.
- **No paid credentials**: the environment's secrets include nothing that spends money. Paid
  services are answered by a fake.

## The stages

### Unit: every push

- **Holds**: the type check, the linter, and the small tests in `tests/unit/`.
- **May touch**: one process. No network, no database, no files beyond a temporary folder.
- **Runs**: anywhere. On a laptop before pushing, and in the pipeline on every push.
- **Budget**: a couple of minutes for the whole stage. If it grows past that, a test is in the
  wrong stage.
- **Examples**: a parsing rule, a scoring formula, the logic of a pipeline stage on a fixture
  of ten rows with an in-memory store, a contract's validator on shared valid and invalid
  examples.

### Integration and deployment: every pull request

Runs the unit stage first, then these two, in the pipeline, against the test environment.

- **Deployment** (`tests/deployment/`): would this change deploy and start? The pull request's
  migrations are applied to the test database the way a deploy applies them. The deployed
  preview of the change starts and answers its health check at the right commit. Access rules
  refuse what they should.
- **Integration** (`tests/integration/`): one part run through its real entry point against
  the test database and storage, with fakes in place of paid services. This is where reruns
  are tested: a stage run twice, and once after an interruption, ends in one state and makes
  one paid call (counted on the fake).
- **Budget**: about ten minutes.

### Data, ML and end to end: nightly

Runs against `main`, in the pipeline, on a hosted machine, against the test environment. The
run starts by rebuilding the test environment from `main`'s migrations and the seed, and by
deploying `main` to the preview environment on a branch kept for that. The end-to-end tests
run against that deployment, never against staging or production.

- **Data** (`tests/data/`): the mock data checked against its written expectations; the
  known-case set pushed through the real pipeline.
- **ML** (`tests/ml/`): behaviour tests on the mock models, the split and leakage check, the
  cheap training checks on a tiny sample, evaluation sets for prompts and models.
- **End to end** (`tests/e2e/`): one thin run per main path through the whole deployed system,
  on a tiny input. For a web app, the main journeys in a browser.
- The free part starts by itself. The paid part has no schedule and waits for the owner
  (below).

## Tests that cost money

**What counts as cost**: anything billed per use beyond the pipeline's own machine. A GPU
host, a paid model or API call, a paid outside service.

- **A paid test is marked as paid** and is left out of every automatic run by default.
- **Automatic stages hold no credentials for paid services.** A paid test that someone forgot
  to mark then fails instead of spending.
- **The paid run is announced before it starts**: which tests, and an estimate of the cost. It
  has no schedule. The owner starts it by hand, and starting it is the approval. One start
  covers one run.
- **Each paid test carries its own cap in code**: the most items it will send, the most it
  will spend.
- **The free checks come first.** A paid training or evaluation run starts only after the
  cheap checks for the same code have passed.
- **Not approved means skipped**, and the report says skipped. It never reads as passed.

## The pipeline files

The pipeline is described in its own folder, one file per stage. These files contain no test
logic. Each one says when it runs, which secrets it may read and which stage commands it
calls.

```
.github/workflows/
├── push.yml             every push: the unit stage
├── pull-request.yml     every pull request: unit, then deployment and integration
├── nightly.yml          on a schedule, against main: the free data, ML and end-to-end tests
└── nightly-paid.yml     the paid tests; no schedule, started by hand by the owner
```

The shape the four files share is in [examples.md](examples.md).

| Stage | Command (pytest shown as the example) |
| --- | --- |
| Unit | lint, type check, `pytest tests/unit` |
| Deployment | `pytest tests/deployment` |
| Integration | `pytest tests/integration` |
| Data, ML, end to end | `pytest tests/data tests/ml tests/e2e` |
| The same, paid | `pytest tests/data tests/ml tests/e2e -m paid --paid` |

One command per stage and one folder per command. Which service runs the pipeline is a
`tech-stack` matter.

## Reports

Every run says what ran, what failed and what was skipped. The nightly result goes to the
owner. A stage that ran nothing does not report success.
