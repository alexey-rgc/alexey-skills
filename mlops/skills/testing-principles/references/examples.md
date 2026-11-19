# Shapes of tests

Read this when you are about to write a new test and want to see the shape it could take.

These are shapes, not templates. Every name here is a placeholder. Take the idea, then write
the test in the project's own terms, language and tools. Where the project already has tests
of the same kind, follow those before this file. No project needs every shape below.

## Shapes

Each shape is written as given, when, then. It says what the test sets up, what it does and
what it checks. How to write that in code is yours to decide.

**A value worked out by hand.** For a rule with one right answer.

```
given   an input small enough to work out on paper
when    the rule runs
then    the result equals the value you worked out, not one copied from the rule's output
```

**A property.** For when no single right answer exists.

```
given   many inputs, or one input changed in a way that should not matter
when    the code runs on each
then    something that must always hold does hold
        (the result survives a round trip, a rerun changes nothing, an order does not matter)
```

**A bug, reproduced.** Written before the fix.

```
given   the smallest input that shows the bug
when    the code runs
then    the correct behaviour is asserted, so the test fails today and passes after the fix
```

**A rerun.** For anything that may run twice or be interrupted.

```
given   work with N items, and a fake in place of the paid service that counts its calls
when    the work runs twice, or is interrupted partway and run again
then    the stored result is the same as after one clean run
and     the fake was called once per item
```

**A refusal.** For access rules and guards.

```
given   something that exists and should be refused (write it first, or the test proves nothing)
when    the one who should be refused tries to read or change it
then    they get nothing, and the one who is allowed still can
```

**Pinning what exists.** Before changing code whose behaviour nobody wrote down.

```
given   real inputs the code handles today
when    the current code runs
then    what it does now is recorded as the expectation, right or wrong
        (a later difference is then a question for the owner, not a silent change)
```

**Planted problems.** For a check that guards data.

```
given   mock data with a known number of each problem put in by hand
when    the check runs over it
then    it reports exactly those problems, no more and no fewer
```

**Model behaviour.** Beside the score, never instead of it.

```
given   an input, and the same input changed in a way that should not change the answer
        (or changed in a way that should move it in a known direction)
when    the model scores both
then    the answers are the same (or moved the expected way)
```

**Quality, reported.** For a paid run on a hosted model, and for a build's pass over the known cases.

```
given   the known cases, capped at a stated number
when    the model answers them
then    the score is written into the run's report for the owner
        (the test asserts only that it ran and how many cases it sent)
```

## Files that hold agreed answers

Data files beat answers written into test code: a person can read and correct them. The fields
below are the idea, not a required format.

Known cases:

```yaml
- input: <what goes in>
  expected: <the agreed answer>
  agreed_by: <a person, and when>
  added_because: <the failure this case came from, if any>
```

Examples that both sides of a contract are tested against:

```yaml
valid:
  - <a record that must be accepted>
invalid:
  - because: <the one reason this must be refused>
    record: <the record>
```

Expectations on a data set:

```yaml
- expectation: <a sentence a person can check, such as "every row has an id">
  counted_by: <the query or check that counts the rows breaking it>
```

## Configuration

Small pieces, to show where a thing is said. The names and values belong to the project.

Marking a test as paid, so that a default run skips it and reports it as skipped:

```toml
[tool.pytest.ini_options]
markers = ["paid: costs money; runs only when the owner approved the run"]
```

How the approved run switches paid tests on (a flag, a setting) is the project's choice.

The shape every pipeline file shares. Each stage's file differs only in these four places:

```yaml
on: <the stage's trigger>            # push, pull_request, a merge to main, or a nightly schedule
concurrency: test-branch             # only for stages that share the lasting test database
jobs:
  stage:
    env: <only what this stage may read>   # paid credentials appear in the paid file alone
    steps:
      - run: <the stage's one command>
```

Which trigger, command and credentials each stage has is in
[stages-and-pipeline.md](stages-and-pipeline.md). Which folder a test goes in is in
[test-layout.md](test-layout.md).

## Before calling a test done

- Did you see it fail for the reason it exists?
- Where did the expected value come from, if not from the code under test?
- What does it touch, and is it in the folder for that?
- Does it cost money? Then it is marked, and it waits for the owner.
