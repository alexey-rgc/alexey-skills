# Stages and the pipeline

Read this when deciding which stage a test belongs to, setting up or changing the pipeline, or
when a test would cost money.

## The idea

Cheap checks run often and dear ones rarely. A check that fails in ten seconds on a push saves
the ten minutes of a pull-request run, and a pull-request run saves a night. So every test has
one stage, and the stage is decided by two questions: what does the test touch, and what does
it cost?

## The test environment

Every stage after unit runs against a hosted environment set aside for tests.

- **What it is**: the preview environment. Hosted databases and hosted storage of the same
  kind as production, used only by tests and by the previews of pull requests. It is not
  production, not staging and not a development database. No test points at those.
- **One database per pull request, and one that lasts.** A pull request's tests run against a
  database built for that pull request, so one change's schema never meets another's and its
  runs do not wait their turn. The release check and the broad run share one lasting test
  database, and take turns on it.
- **What it holds**: mock data and mock models. Mock data is invented, small and shaped like
  the real thing. A mock model is a tiny model with the real one's interface. No real client
  data goes in, and so no model the project trained on real data is scored here.
- **How it is filled**: from the repository: the migrations build the schema and
  `tests/seed/` fills it. Any of these databases can be rebuilt from nothing, so nobody edits
  one by hand.
- **Who reaches it**: the pipeline, and the preview deployment of each pull request. Its
  credentials live in the pipeline's secrets and in the hosting platforms' preview settings,
  and nowhere else. Laptops keep pointing at their own local stack for development, and no
  laptop points at the test environment.
- **Runs keep apart**: each run writes under its own run id and reads only that, so a
  leftover row from an earlier run cannot make a test pass or fail.
- **No paid credentials**: the environment's secrets include nothing that spends money. In a
  deployed preview, paid services are answered by a stand-in that ships with the code. In a
  test that runs in one process, by a test double.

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
  database is built from its migrations, the way a deploy applies them. The deployed
  preview of the change starts and answers its health check at the right commit. Access rules
  refuse what they should.
- **Integration** (`tests/integration/`): one part run through its real entry point against
  the test database and storage, with fakes in place of paid services. This is where reruns
  are tested: a stage run twice, and once after an interruption, ends in one state and makes
  one paid call (counted on the fake).
- **Budget**: about ten minutes.

### Release check: every merge to the main branch

A merge builds the new version without switching to it. The release check decides whether it
is switched on.

- **Holds** (`tests/release/`): one or two thin runs through the whole deployed system, on a
  tiny input: the main path of the pipeline, and for a web app the one journey that must
  work.
- **Runs**: in the pipeline, against the new commit deployed to the preview environment on a
  branch kept for that, with the lasting test database rebuilt from the commit's migrations
  and the seed.
- **Budget**: minutes. It runs on every merge, so anything slower belongs to the broad run.
- **A pass switches the version on. A fail leaves the version before it running**, and the
  owner is told. An ordinary change waits for nothing else.

### Data, ML and end to end: the broad run

Runs in the pipeline, on a hosted machine, against the test environment: each night that the
main branch has moved, and by hand on the branch of a major change, which is not merged until
it passes. The run starts by rebuilding the lasting test database from the commit's
migrations and the seed, and by deploying the commit to the preview environment on the branch
kept for that. The end-to-end tests run against that deployment, never against staging or
production.

- **Data** (`tests/data/`): the mock data checked against its written expectations; the
  known-case set pushed through the real pipeline.
- **ML** (`tests/ml/`): behaviour tests on the mock models, the split and leakage check, the
  cheap training checks on a tiny sample, evaluation sets of invented or cleared cases for
  prompts and models.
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
- **The free checks come first.** A paid test, and a build on staging, start only after the
  cheap checks for the same code have passed.
- **A paid test calls the real service from the pipeline's own machine**, where the
  credential is. A deployed preview holds no paid credential, so a paid test never goes
  through one.
- **A paid test proves the paid path works, and may score a prompt against a hosted model on
  cleared cases. It does not score a model the project trained.** That is done in the model's
  build, on staging (`architecture-design`, the ML reference).
- **Not approved means skipped**, and the report says skipped. It never reads as passed.

## The pipeline files

The pipeline is described in its own folder, one file per stage. These files contain no test
logic. Each one says when it runs, which secrets it may read and which stage commands it
calls.

```
.github/workflows/
├── push.yml             every push: the unit stage
├── pull-request.yml     every pull request: unit, then deployment and integration
├── release.yml          every merge to main: the release check, then the switch
├── nightly.yml          the broad run: the free data, ML and end-to-end tests, each night
│                        and by hand on the branch of a major change
└── nightly-paid.yml     the paid tests; no schedule, started by hand by the owner
```

The shape the five files share is in [examples.md](examples.md).

| Stage | Command (pytest shown as the example) |
| --- | --- |
| Unit | lint, type check, `pytest tests/unit` |
| Deployment | `pytest tests/deployment` |
| Integration | `pytest tests/integration` |
| Release check | `pytest tests/release` |
| Data, ML, end to end | `pytest tests/data tests/ml tests/e2e` |
| The same, paid | `pytest tests/data tests/ml tests/e2e -m paid --paid` |

One command per stage and one folder per command. Which service runs the pipeline is a
`tech-stack` matter.

## Reports

Every run says what ran, what failed and what was skipped. The nightly result goes to the
owner, and so does a release check that failed. A stage that ran nothing does not report
success.
