# Stages and the pipeline

Read this when deciding which stage a test belongs to, setting up or changing the pipeline, or
when a test would cost money.

## The idea

Cheap checks run often and dear ones rarely. A check that fails in ten seconds on a push saves
the ten minutes of a pull-request run, and a pull-request run saves the long nightly test. So every test has
one stage, and the stage is decided by two questions: what does the test touch, and what does
it cost?

## The test environment

Every stage after unit runs against a hosted environment set aside for tests.

- **What it is**: the preview environment. A hosted database and hosted storage of the same
  kind as production, used only by tests and by the previews of pull requests. It is not
  production, not staging and not a development database. No test points at those.
- **One per pull request.** A pull request's tests run against a database built for that pull
  request, so one change's schema never meets another's and no run waits its turn.
- **What it holds**: mock data and mock models. Mock data is invented, small and shaped like
  the real thing. A mock model is a tiny model with the real one's interface. No real client
  data goes in, and so no model trained on real data is checked here.
- **How it is filled**: from the repository: the migrations build the schema and
  `tests/seed/` fills it. It can be rebuilt from nothing, so nobody edits it by hand.
- **Who reaches it**: the pipeline, and the preview deployment of the pull request. Its
  credentials live in the pipeline's secrets and in the hosting platforms' preview settings,
  and nowhere else. Laptops keep pointing at their own local stack for development, and no
  laptop points at the test environment.
- **Runs keep apart**: each run writes under its own run id and reads only that, so a
  leftover row from an earlier run cannot make a test pass or fail.
- **No paid credentials**: the environment's secrets include nothing that spends money. Paid
  services are answered by a fake: one that ships with the code in a deployed preview, one
  from `tests/support/` in a test that runs in one process.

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

- **Deployment** (`tests/deployment/`): would this change deploy, start and work? The pull
  request's database is built from its migrations, the way a deploy applies them. The deployed
  preview of the change starts and answers its health check at the right commit. Access rules
  refuse what they should.
- **Integration** (`tests/integration/`): one part run through its real entry point against
  the test database and storage, with fakes in place of paid services. This is where reruns
  are tested: a stage run twice, and once after an interruption, ends in one state and makes
  one paid call (counted on the fake).
- **One run through the whole system**, on a tiny input, closes the deployment tests: the
  main path of the pipeline, and for a web app the one journey that must work. This run completes the pre-merge checks. Observe the actual deployed revisions after release.
- **These checks are required before a merge**, on a branch that is up to date with the main
  branch.
- **Budget**: about ten minutes.

### Data, ML and end to end: the nightly test, on demand

It keeps its name and has no schedule. The person or agent doing the work starts it on a pull
request, and it runs in
the pipeline, on a hosted machine, against that pull request's database and preview. Start
it before merging a big change. An ordinary change does not wait for it.

- **Data** (`tests/data/`): the mock data checked against its written expectations; the
  known-case set pushed through the real pipeline.
- **ML** (`tests/ml/`): behaviour tests on the mock models, the split and leakage check, the
  cheap training checks on a tiny sample, evaluation sets of invented or cleared cases for
  prompts and models.
- **End to end** (`tests/e2e/`): one thin run per main path through the whole deployed system,
  on a tiny input. For a web app, the main journeys in a browser.
- Neither the free part nor the paid part has a schedule. The paid part waits for the owner
  (below).

## Tests that cost money

**What counts as cost**: metered model, GPU and external service calls beyond the CI budget for the runner and ordinary preview infrastructure. A GPU
host, a paid model or API call, a paid outside service.

- **A paid test is marked as paid** and is left out of every automatic run by default.
- **Automatic stages hold no credentials for paid services.** A paid test that someone forgot
  to mark then fails instead of spending.
- **The paid run is announced before it starts**: which tests, and an estimate of the cost. It
  has no schedule. The owner starts it by hand, and starting it is the approval. One start
  covers one run.
- **Each paid test carries its own cap in code**: the most items it will send, the most it
  will spend.
- **The free checks come first.** A paid test, and a build on staging, start only after the
  cheap checks for the same code have passed.
- **A paid test calls the real service from the pipeline's own machine**, where the
  credential is. A deployed preview holds no paid credential, so a paid test never goes
  through one.
- **A paid test proves the paid path works**: a hosted model answers a prompt on cleared
  cases, a GPU host boots, runs a mock model and powers off. It does not check a model the
  project trained. That is done in the model's build, on staging (`architecture-design`, the
  ML reference).
- **Not approved means skipped**, and the report says skipped. It never reads as passed.

## The pipeline files

The pipeline is described in its own folder, one file per stage. These files contain no test
logic. Each one says when it runs, which secrets it may read and which stage commands it
calls.

```
.github/workflows/
├── push.yml             every push: the unit stage
├── pull-request.yml     every pull request: unit, then deployment and integration
├── nightly.yml          the nightly test: the free data, ML and end-to-end tests, started
│                        by hand on a pull request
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

Every run says what ran, what failed and what was skipped. The nightly test's result goes to
the owner. A stage that ran nothing does not report success.
