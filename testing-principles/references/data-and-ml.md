# Testing data pipelines and models

Read this when testing a pipeline stage, a data set, a trained model, a prompt or an LLM step.

Each point says which stage its tests run in. The stages are in
[stages-and-pipeline.md](stages-and-pipeline.md).

## Two questions, kept apart

**Report code checks and model quality separately** `[3.01]`. Code checks pass or fail and can
block a change. Model quality is a number beside a baseline, for the owner to judge. A
pipeline can be correct and the model poor, or the reverse, and the fixes differ.

## Data

- **Check every data set entering a part against written expectations** `[3.02]`: columns,
  types, required keys, allowed values, a plausible row count. Stop or set aside on failure.
  Wrong data otherwise flows on silently into labels and deliveries. The check itself is part
  of the pipeline and runs on every batch. Its logic is tested in the unit stage; nightly, the
  whole pipeline is run over the mock data in the test environment, including rows made to
  break each expectation.
- **Test each stage's logic on a hand-made fixture of a few rows** `[3.04]` that includes the
  awkward ones: empty input, duplicates, missing values, an unknown category. These run in
  seconds and show exactly which rule broke. Unit stage.
- **Test the rerun** `[3.05]`. For any stage that may be run again: run it twice, and once
  after an interruption, then assert one end state and one paid call. Reruns are the normal
  way to recover, and duplicates or double charges appear only there. Pull-request stage,
  against the test database, with a fake counting the paid call.
- **Keep a small versioned set of known cases with agreed answers** `[3.06]`. Run it after any
  change to a stage, a prompt or a model, and add each real failure to it. It is the nearest
  thing to a right answer that a pipeline has. Nightly; paid where it calls a paid model.

## Trained models

- **Write behaviour tests beside the score** `[3.08]`: cases that must be right, input changes
  that must not alter the answer ("6 x 330ml" rewritten as "6x330 ml" does not flip a match),
  and changes that must move the answer in a known direction. An average hides the specific
  failures users meet. Nightly: free on the mock model, which proves the code around the
  model; paid on the real model, which is the only run that says anything about its quality.
- **Before a costly training run, run cheap checks on a tiny sample** `[3.09]`: output shapes,
  the starting loss near its expected value, the loss falling, a handful of examples
  memorised. Training bugs raise no errors, and these checks take minutes where a GPU run
  takes hours. Nightly on a CPU, and by hand before any paid training run.
- **Test the split** `[3.10]`: no item, and no near-copy under the project's definition of
  "same item", sits in both training and test data. Leaked items make a model look better than
  it is, and nothing else reports it. Nightly, and whenever the split or its rule changes.
- **Where results vary between runs, fix the random seed if possible** `[3.11]`. Otherwise
  assert within a stated tolerance or over several runs, and write down where the tolerance
  came from. An exact-match test on a random process fails for no reason, or gets loosened
  until it checks nothing.

## Prompts and LLM steps

**Test an LLM step in layers** `[3.12]`:

1. **Code assertions on every change**: format, required fields, banned content. Run against
   recorded replies in the unit or pull-request stage.
2. **An evaluation set when the prompt or the model changes**: inputs with agreed or graded
   outputs, starting from twenty to fifty cases drawn from real failures. Nightly, and paid
   when it calls a paid model.
3. **A human read of samples.**

Only code-graded checks block a change. A judge model (one asked to grade another model's
output) is itself unverified until it has been compared with human labels, so its verdict
informs the owner and does not gate.
