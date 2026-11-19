---
name: model-evaluation
description: Qualify an ML training method for representative scopes and decide whether a trained candidate has sufficient held-out evidence for automatic promotion. Includes a paired classification evaluator for two-judge silver labels.
---

# Qualify a method

Before tuning, record the target population, unit of independent sampling, scope and class slices, metric, minimum evidence and disqualifying behaviours. Freeze the split, judge model revisions, prompts and sampling procedure. Separate training, tuning and final scoring by the project's item or near-copy key. For time-dependent predictions, preserve the decision-time cutoff as well.

At adoption, compare with the current method on the same data. Repeat training on representative scopes where feasible and retain each seed's result. Two runs on one scope give an initial indication of variability there. Record the scope families qualified, the evidence for transferring the method, exclusions, and which changes require requalification. A new scope outside that evidence needs qualification. The owner sets the per-build cap and approves the policy once. An ordinary build trains once.

# Evaluate a build

1. From the actual snapshot export the full train, validation (when used) and held-out membership with canonical leakage groups. Freeze an independently prepared manifest before reading candidate predictions. A behaviour case can be a transformed input with a specified expected label.
2. Score candidate and incumbent on identical held-out cases. Keep every sampled case, including judge disagreements. Report proxy accuracy, coverage, counts, both judge revisions and prompt versions, paired change and uncertainty for the whole sample and each required slice. Independently verifiable known cases and behaviour cases must all pass.
3. Low judge coverage, thin slices, failed cases, reaching the configured spend cap or performance below the agreed floor holds the build. Prediction agreement with the incumbent is diagnostic. Review unexplained changes against the labelled cases. A qualified candidate can correct the incumbent under the agreed paired-score rule. With human labels available, calibrate judges on them. Without them, describe the score as a proxy for correctness.
4. Attach the decision and manifest digest to the immutable bundle. Production consumes only a decision from the trusted build publisher.

## Classification CLI

Before training run `python3 scripts/evaluate.py --check-split MANIFEST.json` on the exported membership. After inference run `python3 scripts/evaluate.py MANIFEST.json PREDICTIONS.json`. It prints one JSON record and exits zero only for promotion. [Example manifest](examples/manifest.json) and [matching predictions](examples/predictions.json) are a small executable fixture. Set project thresholds using qualification evidence. The fixture's thresholds are for demonstration.

Each proxy test row is one independent group. Select one representative per group up front or use a project evaluator with clustered uncertainty. The CLI reports approximate 95% Wilson score intervals and conservative paired delta intervals (paired win/loss probabilities). Gates use the lower endpoints. Intervals describe held-out sampling uncertainty conditional on the recorded labels and trained models. Measure training-seed variation during qualification. The report retains counts for disagreement and per-slice coverage. For regression, ranking, multilabel metrics or correlated observations use the corresponding task metric and a paired group-level interval with the same evidence contract.

The manifest names the expected incumbent (null for first release), candidate scope, explicit qualified scopes, required slice limits and maximum spend. The predictions identify the exact manifest bytes by SHA-256. Keep both alongside the immutable snapshot and the actual training inventory. Re-freeze and review a changed evaluation population or judge protocol before comparing scores across builds.
