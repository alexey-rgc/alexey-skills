# 03. Data and ML

Covers tests for data pipelines and for systems with trained or paid models. General test levels are in 01, trusting a test is in 02, fakes for paid calls and test environments are in 04.

## Ideas

**Two questions, kept apart: is the code correct, and is the model good?** Google's rules for ML say to test the plumbing separately from the learning `[Zinkevich]`. Code correctness is pass or fail and can block a change. Model quality is a number against a baseline, and whether it is good enough is a decision `[Jordan 2020]`.

**Data is input nobody on the project wrote, so it is checked where it enters.** Google's data validation work treats a schema (expected columns, types, ranges and allowed values) as a test that runs on every batch `[Breck 2019*]` `[TFDV guide]`. In dbt (a data transformation tool) a data test is simply a query that returns the rows breaking an expectation `[dbt docs]`. Stale data is nearly always better than wrong data, so a failed check stops the stage `[SRE workbook ch13]`.

**A stage is tested like any code, plus two things: reruns and known cases.** Small fixtures of a few rows cover the logic. A pipeline is rerun after every failure, so "run twice, same result" is a test and not a hope. A small set of cases with agreed answers ("golden data"), pushed through the real pipeline, catches what small tests cannot `[SRE workbook ch13]`.

**Models fail quietly, so test behaviour and not only a score.** A training bug rarely raises an error: the model just gets a little worse `[Karpathy 2019]`. Accuracy on data kept back for testing overstates how well a model behaves `[Ribeiro 2020*]`. Behaviour tests state what must hold: for a product matcher, rewriting "6 x 330ml" as "6x330 ml" must not flip a match.

**For prompts and LLM steps, the test suite is an evaluation set: inputs with agreed or graded outputs.** Start with 20 to 50 cases drawn from real failures, grade by code where possible and read the outputs `[Anthropic 2026]` `[Husain 2024]`. A judge model (one asked to grade another model's output) is itself a model: it needs checking against human labels, and the criteria shift as people grade `[Shankar 2024*]`.

**Leakage and randomness are how ML numbers lie.** Leakage means information from the test data reaching training, and a survey found it behind errors in 329 papers across 17 fields `[Kapoor 2023*]`. The owner's own classifier had size variants of training products in its validation set (15 of 322) `[2026-09-29-classification-v2-split-rule.md]`. Randomness means one run proves little, so results need fixed seeds, tolerances or several runs `[Anthropic 2026]`.

## Candidate points

- [x] **3.01** Report code checks and model quality separately: code checks pass or fail and can block a change, model quality is a number beside a baseline for the owner to judge. *Why:* a pipeline can be correct and the model poor, or the reverse, and the fixes differ. `[Zinkevich]` `[Jordan 2020]`
- [x] **3.02** Check every dataset entering a part against written expectations (columns, types, required keys, allowed values, a plausible row count), and stop or set aside on failure. *Why:* wrong data flows on silently into labels and deliveries. `[Breck 2019*]` `[dbt docs]` `[RGC PIPE-002]`
- [ ] **3.03** **[Alexey's notes]** When a check discards records, report how many and why, and test the discard path. *Why:* dropping every record from one source in silence looks the same as a source that sent none. `[law-needs-a-test.md]`
- [x] **3.04** Test each stage's logic on a hand-made fixture (prepared test input) of a few rows that includes the awkward ones: empty input, duplicates, missing values, an unknown category. *Why:* small fixtures run in seconds and show exactly which rule broke. `[SRE workbook ch13]` `[Yan 2020]`
- [x] **3.05** For any stage that may be rerun, test the rerun: run it twice, and once after an interruption, then assert one end state and one paid call. *Why:* reruns are the normal recovery path, and duplicates or double charges appear only there. `[SRE workbook ch13]` `[RGC TEST-007]`
- [x] **3.06** Keep a small versioned set of known cases with agreed answers. Run it after any change to a stage, prompt or model and add each real failure to it. *Why:* it is the nearest thing to a right answer that a pipeline has. `[SRE workbook ch13]` `[Anthropic 2026]`
- [ ] **3.07** **[RGC standard]** Give stored human judgements a round-trip test: save one, reload it the way the screen does, assert what the reviewer sees. *Why:* a label stored or shown wrongly is otherwise found only by a reviewer, after it has been used. `[RGC TEST-005]`
- [x] **3.08** For a trained model, write behaviour tests beside the score: cases that must be right, input changes that must not alter the answer, and changes that must move it in a known direction. *Why:* an average hides the specific failures users meet. `[Ribeiro 2020*]` `[Jordan 2020]` `[Segura 2016*]`
- [x] **3.09** Before a costly training run, run cheap checks on a tiny sample: output shapes, the starting loss near its expected value, the loss falling, a handful of examples memorised. *Why:* training bugs raise no errors, and these checks take minutes where a GPU run takes hours. `[Karpathy 2019]` `[Jordan 2020]`
- [x] **3.10** Test the split: no item, and no near-copy under the project's definition of "same item", sits in both training and test data. *Why:* leaked items make a model look better than it is, and nothing else reports it. `[Kapoor 2023*]` `[Yan 2020]`
- [x] **3.11** Where results vary between runs, fix the random seed if possible. Otherwise assert within a stated tolerance or over several runs, and write down where the tolerance came from. *Why:* an exact-match test on a random process fails for no reason, or gets loosened until it checks nothing. `[Karpathy 2019]` `[Anthropic 2026]`
- [x] **3.12** Test an LLM step in layers: code assertions on every change (format, required fields, banned content), an evaluation set on prompt or model changes, a human read of samples. Let only code-graded checks block a change. *Why:* a judge model is unverified until it is compared with human labels. `[Husain 2024]` `[Shankar 2024*]` `[RGC TEST-004]`

## Where sources disagree

- **May a judge model block a change (3.12)?** The RGC standard lets only deterministic assertions gate. Husain and Anthropic accept a judge once it agrees with human labels.
- **Thresholds or comparisons.** Yan asserts fixed quality thresholds inside tests. Jordan and Zinkevich treat quality as a report to compare and review, which 3.01 follows.
- **How much apparatus.** The ML Test Score lists 28 tests and monitors `[Breck 2017*]`, and Google's validation system serves hundreds of teams. Both are big-company scale. These points keep the handful one person can run.
- **Volume or care in evaluation sets.** Anthropic's documentation prefers many automatically graded cases `[Anthropic docs]`. Husain and Yan start from reading and labelling a small number by hand `[Yan 2025]`.
