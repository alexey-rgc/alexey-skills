# Testing data pipelines and models

Read this when testing a pipeline stage, a data set, a trained model, a prompt or an LLM step.

Each point says which stage its tests run in. The stages are in
[stages-and-pipeline.md](stages-and-pipeline.md).

## Two questions, kept apart

**Report code checks and model quality separately**. Code checks pass or fail and can
block a change. Model quality is a number beside a baseline, for the owner to judge. A
pipeline can be correct and the model poor, or the reverse, and the fixes differ.

**They are also answered in two places.** The tests in this file run in the test environment,
on mock data and mock models, and prove the code. A model the project trains is checked in
its build, on staging, with the real frozen snapshot. Use the [evaluation skill](../../model-evaluation/SKILL.md) for split checks, coverage, paired scores, uncertainty and mandatory cases. No test points at staging, and no model
trained on real data is brought into the test environment. A hosted model behind a prompt is
the one case a paid test may score, on invented or cleared cases.

"Nightly" below names the nightly test, which has no schedule: it runs when someone starts
it.

## Data

- **Check every data set entering a part against written expectations**: columns,
  types, required keys, allowed values, a plausible row count. Stop or set aside on failure.
  Wrong data otherwise flows on silently into labels and deliveries. The check itself is part
  of the pipeline and runs on every batch. Its logic is tested in the unit stage; nightly, the
  whole pipeline is run over the mock data in the test environment, including rows made to
  break each expectation.
- **Test each stage's logic on a hand-made fixture of a few rows** that includes the
  awkward ones: empty input, duplicates, missing values, an unknown category. These run in
  seconds and show exactly which rule broke. Unit stage.
- **Test the rerun**. For any stage that may be run again: run it twice, and once
  after an interruption, then assert one end state and one paid call. Reruns are the normal
  way to recover, and duplicates or double charges appear only there. Pull-request stage,
  against the test database, with a fake counting the paid call.
- **Keep a small versioned set of known cases with agreed answers**. Run it after any
  change to what a stage decides (its logic, a prompt, a model), by starting the nightly test
  on the pull request, and add each real failure to it. It is the nearest
  thing to a right answer that a pipeline has. Nightly; paid where it calls a paid model. The
  same set runs on the new model in every build, where a failure keeps it from going live.

## Trained models

- **Write behaviour tests beside the score**: cases that must be right, input changes
  that must not alter the answer ("6 x 330ml" rewritten as "6x330 ml" does not flip a match),
  and changes that must move the answer in a known direction. An average hides the specific
  failures users meet. Nightly, free, on the mock model, which proves the code around the
  model. The same cases run on the new model in its build, on staging, and that run is the
  one that says anything about its quality.
- **Before a costly training run, run cheap checks on a tiny sample**: output shapes,
  the starting loss near its expected value, the loss falling, a handful of examples
  memorised. Training bugs raise no errors, and these checks take minutes where a GPU run
  takes hours. Nightly on a CPU, and as the first step of every build and every exploratory
  run on a GPU.
- **Test the split**: no item, and no near-copy under the project's definition of
  "same item", sits in both training and test data. Leaked items make a model look better than
  it is, and nothing else reports it. In the nightly test, which is started whenever the
  split or its rule changes. Also check the actual membership and near-copy groups before training each official build.
- **Where results vary between runs, fix the random seed if possible**. Otherwise
  assert within a stated tolerance or over several runs, and write down where the tolerance
  came from. An exact-match test on a random process fails for no reason, or gets loosened
  until it checks nothing.

## Prompts and LLM steps

**Test an LLM step in layers**:

1. **Code assertions on every change**: format, required fields, banned content. Run against
   recorded replies in the unit or pull-request stage.
2. **An evaluation set when the prompt or the model changes**: inputs with agreed or graded
   outputs, starting from twenty to fifty cases drawn from real failures. A set of invented
   or cleared cases lives in `tests/ml/` and runs nightly, paid when it calls a paid model. A
   set that holds real client items stays with the snapshots on staging and runs in the
   build.
3. **A human read of samples.**

Only code-graded checks block a change. A judge model (one asked to grade another model's
output) is itself unverified until it has been compared with human labels, so its verdict
informs the owner and does not gate a code change. A model build uses the qualified evaluation policy. Report all sampled cases, judge coverage and per-slice uncertainty with the proxy score.

## Experiments

An experiment needs no tests, but its numbers are worth nothing without a baseline run on the
same data, recorded seeds, and a check that no test item sits in training. Those are lines
of its charter, in `architecture-design`'s experiments reference, not tests in `tests/`.
