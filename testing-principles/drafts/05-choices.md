# 05. Draft 0.1 of the testing skill: what it is built from, and the choices left to you

The draft is in [../SKILL.md](../SKILL.md) with four files under [../references/](../references/).
This file is for your review. No session loads it.

Tick one option per choice, or write over it. **(drafted)** marks what the skill says today.

## What the draft is built from

- **Your 22 ticks**: 4 in file 01, 8 in file 02, 10 in file 03. All are in the draft. In the
  reference files each carries its number in square brackets, for example `[2.04]`. The tags
  come out when the skill is final.
- **Your stage model**: unit on every push, integration and deployment on every pull request,
  data, ML and end to end nightly, anything that costs money held for your approval.
- **Your alternatives**: 1.04 (most tests small) and 2.11 (test and code in either order).
- **File 04 has no ticks.** I took that as "replaced by your stage model", and left its points
  out except where your model needs them. Those are listed in choice C9 for you to confirm.

## Choices

### C1. Type check and lint on every push

Your model names unit tests for every push. The type checker and linter are cheaper still.

- [ ] **(drafted)** They run on every push, before the unit tests.
- [ ] They run on the pull request only, as `tech-stack` says today.

### C2. What a "deployment test" is

You named deployment tests without defining them. The draft's reading: would this change
build, migrate and start?

- [ ] **(drafted)** Every app builds; all migrations apply from empty to a disposable database; the app starts and answers its health check; access rules refuse what they should.
- [ ] That, plus a smoke check against the preview deployment the platform makes for the pull request.
- [ ] Something else (write it here).

### C3. Data and ML logic on tiny fixtures

You ticked 1.03 (name a test by what it touches) and 3.04 (stage logic on a fixture of a few
rows, runs in seconds). Your model sends "data and ML tests" to the nightly run.

- [ ] **(drafted)** The stage follows what a test touches. Logic on a hand-made fixture is a unit test and runs on every push. `tests/data/` and `tests/ml/` hold only what needs real data or a real model, and run nightly.
- [ ] Everything about data or models goes in `tests/data/` and `tests/ml/` and runs nightly, fixtures included.

### C4. How a paid test is kept from running by accident

- [ ] **(drafted)** A paid mark on the test, left out of default runs, and automatic stages hold no credentials for paid services, so an unmarked paid test fails instead of spending.
- [ ] Separate `paid/` sub-folders under `data/`, `ml/` and `e2e/`, plus the missing credentials.
- [ ] The mark alone.

### C5. How you approve a paid run

GitHub can hold a job until a named person approves it, but on the Free, Pro and Team plans
only for public repositories (read in GitHub's documentation on 2026-11-17).

- [ ] **(drafted)** The paid workflow has no schedule. The nightly report lists the paid tests that are waiting and their estimated cost, and you start the run by hand.
- [ ] The paid run starts nightly by itself under a monthly budget you set once, and stops when the budget is used.
- [ ] GitHub's approval gate, on a plan or repository type that has it.

### C6. What counts as cost

- [ ] **(drafted)** Anything billed per use beyond the pipeline's own machine: a GPU host, a paid model or API call, a paid outside service. Any amount.
- [ ] The same, but a run estimated under a small amount (say £1) may start by itself.

### C7. Where unit tests live in a monorepo

- [ ] **(drafted)** Beside the part they test (`sidecars/pipeline/tests/unit/`), as the `tech-stack` template already does. Root `tests/` holds what no single part owns.
- [ ] Everything under root `tests/`, mirrored by part (`tests/unit/pipeline/`).

### C8. End-to-end browser tests

`tech-stack` says Playwright runs on every pull request. Your model puts end to end in the
nightly run.

- [ ] **(drafted)** Nightly, as you said. The `tech-stack` line is changed to match when this skill is final.
- [ ] One smoke journey (sign in, open the main screen) on the pull request; the rest nightly.

### C9. Points from file 04 that your stage model relies on

None of these was ticked. The draft uses the idea of each. Tick to confirm, or tell me to take
it out.

- [ ] 4.13: checks run in a hosted pipeline. (Your model implies it.)
- [ ] 4.08: in automatic stages, paid and outside calls go to a fake or a recorded reply.
- [ ] 4.07: tests run against a local or test environment, never production.
- [ ] 4.11: cheapest checks first. (This is the stage order itself.)
- [ ] 4.06: migrations applied from empty to a disposable database. (Inside the deployment tests.)
- [ ] 4.05: access rules tested by refusal. (Inside the deployment tests; the `frontend` skill has the test.)

Not used at all: 4.01 to 4.04 (structural checks, linters as tests beyond C1), 4.09 (synthetic
fixtures only), 4.10 (flaky tests), 4.12 (local hook only). `architecture-design` still says
that how to write structural checks "belongs" to this skill; with 4.01 to 4.03 out, nothing
here covers it.

- [ ] Leave structural checks out.
- [ ] Add a short section on them (4.01 to 4.03).

### C10. Reporting

You left 2.12 and 2.13 unticked (back a claim with the command and its output; say what was
run, skipped and not verified). The draft keeps one line of the idea because the paid rule
needs it: a paid test that was not approved is reported as skipped, never as passed.

- [ ] **(drafted)** Keep that one line only.
- [ ] Add 2.12 and 2.13 in full.

### C11. After a red nightly

- [ ] **(drafted)** The result goes to you. Nothing is blocked.
- [ ] A red nightly blocks merging until it is fixed or the test is removed.

### C12. The installed test-first skill

You ticked 2.11 (either order). `superpowers:test-driven-development` demands test-first and
will still load in the same sessions.

- [ ] **(drafted)** Say nothing about it in the skill. Your own skills and instructions outrank a plugin's.
- [ ] Add one line to your global instructions saying this skill governs test order.

### C13. The draft is live

- [ ] **(drafted)** Leave it live so you can see how it behaves.
- [ ] Switch it off until reviewed (`disable-model-invocation: true`).

## Where each ticked point went

| File | Ticked points |
| --- | --- |
| SKILL.md (core points) | 1.01, 1.02, 1.03, 1.04, 2.01, 2.03, 2.04, 2.08, 2.11, 3.01 |
| references/writing-tests.md | 1.01, 1.02, 1.03, 1.04, 2.01, 2.03, 2.04, 2.05, 2.07, 2.08, 2.09, 2.11 |
| references/data-and-ml.md | 3.01, 3.02, 3.04, 3.05, 3.06, 3.08, 3.09, 3.10, 3.11, 3.12 |
| references/stages-and-pipeline.md, references/test-layout.md | Your stage model and folder structure; they also place 2.07 and 3.05 in the pull-request stage |
