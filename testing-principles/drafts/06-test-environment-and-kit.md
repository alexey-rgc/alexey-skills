# 06. The hosted test environment, the pipeline runner and the testing kit

Written 2026-11-17 after your message about hosted testing. It holds three things: what
changed in the draft, the Trigger.dev question, and the testing kit proposed for `tech-stack`.
**Nothing here has been put into `tech-stack`.** Tick what you approve and I will edit it.

## 1. What changed in the draft

- **A test environment.** Every stage after unit runs against a hosted database and hosted
  storage set aside for tests, holding mock data and mock models. Not a local database, not
  staging, not production.
- **Pipeline only.** Integration, deployment, data, ML and end-to-end tests run in the
  pipeline, on a hosted machine. Only the pipeline holds the test environment's credentials.
  A laptop runs the unit stage and nothing else.
- **Examples.** `examples/` has one test per stage in plain Python, the four pipeline files
  and the script that fills the test environment. Its README says what was run and what was
  not.

Three earlier choices in `05-choices.md` are affected: C2 (deployment tests now check the
hosted test database and the deployed preview), C5 (see section 2) and C7 (in a monorepo, the
root `tests/` now holds everything that needs the test environment).

### Choices this opens

**T1. Which hosted database is "the test environment"?** The RGC standard already has one
shared preview database that every pull request's preview reads, filled from staging or
production. That is real data, so it does not fit "mock data".

- [ ] **(drafted)** A dedicated test project: one more hosted Supabase project, used for nothing else, filled with mock data from the repository.
- [ ] A Supabase branch per pull request: its own database, migrated and seeded automatically, deleted on merge. Cleanest isolation, billed by the hour while a branch exists.
- [ ] The standard's shared preview database, with mock rows kept apart by a run id.

**T2. Runs share one test project, so they take turns.**

- [ ] **(drafted)** One run at a time, and each run writes under its own run id. A pull request applies its new migrations on top; the nightly run rebuilds everything from empty.
- [ ] Rebuild from empty on every pull-request run too. Slower, and stricter.

**T3. May anything outside the pipeline reach the test environment?**

- [ ] **(drafted)** No. To run those stages, push and read the pipeline's result.
- [ ] Yes, an agent or a developer may run them from a laptop with the test settings, to reproduce a failure.

## 2. Trigger.dev or GitHub Actions for the pipeline

My view: use both, each for what it does well. Do not move the push and pull-request stages
to Trigger.dev.

| | GitHub Actions | Trigger.dev |
| --- | --- | --- |
| Starts on a push or a pull request | Built in | Needs a GitHub webhook wired to a task |
| Runs the exact commit | Checks it out | Runs only code already deployed to one of its environments |
| Shows pass or fail on the pull request and can block the merge | Built in | Not documented; it would be hand-built |
| The RGC standard | TEST-001 requires a CI workflow on every pull request, and the compliance check reads that file | Named for tracked jobs, not for checks |
| A nightly schedule | Yes | Yes, as a scheduled task |
| A hosted machine | 4 or fewer cores by default | Up to 8 cores and 16 GB; no GPU |
| Wait for a person's approval | Only on public repositories for our plans | Built in: a task can pause on a token until someone completes it, with a timeout |
| Paid and GPU work | Would need its own glue | Already where the GPU power-on and spend switch live |

Where Trigger.dev earns its place:

- **It is the thing under test.** The end-to-end test starts the real task in Trigger.dev's
  test environment and reads what it stored. The example does this.
- **The paid approval.** A nightly task can list the paid tests, estimate the cost, ask you,
  wait without using compute, and run only on your yes. That is exactly your rule, and GitHub
  cannot do it for a private repository on our plans.

Where it does not: as a replacement for the checks on a push and a pull request. It would
mean rebuilding what GitHub gives for free, and the project would fail the standard's TEST-001.

**T4. Who runs what**

- [ ] **(recommended)** GitHub Actions runs every stage. The paid run is started by hand (drafted today). Later, if the nightly paid run becomes routine, move only the approval step to a Trigger.dev task.
- [ ] GitHub Actions for push, pull request and the free nightly; a Trigger.dev task for the paid nightly with approval, now.
- [ ] Trigger.dev for the whole nightly stage; GitHub Actions for push and pull request.

Sources read today: Trigger.dev's documentation on waitpoint tokens, scheduled tasks,
environments, the REST API, GitHub integration and machines; GitHub's documentation on
environments and required reviewers; the RGC standard's TEST items and its environments page.

## 3. The testing kit proposed for tech-stack

One framework per stage. "Already there" means `tech-stack` names it today.

| Stage | Python | TypeScript | Status |
| --- | --- | --- | --- |
| Lint and format | ruff | Biome | Already there |
| Type check | none named today | `tsc` | Python: **new**, see K1 |
| Unit | pytest | Vitest | Already there |
| Unit, properties | Hypothesis, only where a property is asserted | fast-check, same | **New**, optional |
| Fakes for paid calls | A hand-written fake behind the one paid path | The same, in `packages/ai` | **New** as a stated practice; no library |
| Integration | pytest with the Supabase Python client, against the test project | Vitest with the Supabase client | **New**: the test project |
| Deployment | The Supabase CLI applies migrations to the test project; pytest checks the schema and the refusals | Playwright or a plain request for the preview's health check | **New** |
| Access refusals | The `frontend` skill's SQL checks, unchanged | | Already there |
| Data | pytest with DuckDB queries over the mock Parquet file: each query counts the rows breaking one expectation | | **New** as a stated practice; no library |
| ML | pytest with PyTorch on a CPU for training checks and behaviour tests; TensorBoard for quality numbers | | pytest, PyTorch, TensorBoard already there |
| LLM evaluation | pytest over a file of cases with code graders; Langfuse experiments only in a project that already uses Langfuse | The same with Vitest | **New**, see K3 |
| End to end, pipeline | pytest starting Trigger.dev tasks through its API | | **New** |
| End to end, web | | Playwright against the deployed preview | Already there; moves to nightly, see K4 |
| Coverage, read not gated | pytest-cov | Vitest's coverage | **New**, optional |
| Pipeline runner | GitHub Actions, four workflow files | the same | Already there; the four-stage split is **new** |
| Test environment | A dedicated Supabase test project, settings under `TEST_*` in GitHub | the same | **New** |

### Choices

**K1. A Python type checker.** `tech-stack` runs type checks for TypeScript only.

- [ ] **(recommended)** Add pyright to the unit stage.
- [ ] Add mypy.
- [ ] None for Python.

Astral, who make uv and ruff, also have a type checker (`ty`). I have not checked whether it
is stable yet; if it is, it would fit the stack better than pyright.

**K2. Data expectations.**

- [ ] **(recommended)** Plain DuckDB queries in pytest. No new library.
- [ ] Pandera, for expectations written as a schema on a data frame.
- [ ] Great Expectations. Heavier than this size of project needs.

**K3. LLM evaluation sets.**

- [ ] **(recommended)** pytest over a file of cases, graded by code. Langfuse experiments where a project already records calls in Langfuse.
- [ ] A dedicated tool (promptfoo, Inspect or DeepEval).

**K4. Browser tests.** `tech-stack` says Playwright runs on every pull request, and so does
the RGC standard (TEST-002: "run them in CI with the other tests").

- [ ] Nightly only, as your stage model says. This departs from TEST-002.
- [ ] **(recommended)** One smoke journey on the pull request (sign in, open the main screen), the rest nightly. Keeps to the standard.

**K5. Where the kit goes in tech-stack.**

- [ ] **(recommended)** Replace the one line "Checks on every pull request" with a short "Testing" section: the table above, the four stages and the test project. Add `.github/workflows/` and the `tests/` folders to the templates.
- [ ] The section only; leave the templates alone for now.

**K6. The env files.** `tech-stack` lists `.env.local`, `.env.preview`, `.env.staging` and
`.env.live`. The test environment's settings live only in the pipeline.

- [ ] **(recommended)** No `.env.test` file. State that the test settings exist only as GitHub variables and secrets.
- [ ] Add `.env.test` for running those stages by hand (only if T3 is "yes").
