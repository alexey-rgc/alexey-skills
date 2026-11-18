# Design doc example

One finished design doc, to show the shape and the density. The system and every number in it
are invented for illustration. Copy the form, not the content.

---

# Design: run the fine-tuning stage on a rented GPU host

Proposed 2026-11-13 · owner: the pipeline's owner · two decisions needed (at the end)

## Decision asked for

Approve option B: fine-tuning runs on a rented GPU host, started through the pipeline's
existing command. The other four stages stay where they are.

## Context

The matching pipeline runs five stages per order on one workstation. Four take under five
minutes each. Fine-tuning takes 3 h 10 min on the local GPU (`logs/run-0412.log`, ran it) and
blocks the machine for that time. The stage reads training pairs from the `pairs` table and
writes a model folder (`sidecars/pipeline/src/pipeline/stages/finetune.py:40`, read in code). Nothing else
reads the model folder until the next stage starts.

## Goals and non-goals

Goals: fine-tuning finishes in 45 minutes or less per order. The workstation stays free while
it runs. A failed run loses at most 10 minutes of work.

Non-goals: moving any other stage. Serving the model from the GPU host. Running two orders at
the same time.

## Drivers, ranked

1. **Same result.** On the reference order, the remote run's validation score is within 0.5
   points of the local run.
2. **Recovery.** If the host dies mid-run, the job resumes and loses at most 10 minutes.
3. **Cost.** At most £6 per run, and nothing while idle.
4. **Run time.** 45 minutes or less.

Not optimised: concurrency, more than one user.

## Risks

| Failure | How it is reduced | Evidence |
| --- | --- | --- |
| The host is reclaimed at minute 30 and the run starts again from zero. | Checkpoint every 5 minutes to object storage; resume from the last one. | Kill the host at minute 12 of a test run. It resumes from minute 10 or later. |
| The job crashes and the host bills overnight. | The job that powers the host on powers it off when it ends and checks with the provider that it is off. A watchdog every 20 minutes powers off a host with no live job. | Crash the job on purpose. The provider shows the host off within 25 minutes. |
| The remote model differs silently because of library versions. | Same lockfile on both sides; compare scores on the reference order before first real use. | Scores within 0.5 points. |

## Options

| | A. Stay local, run overnight | B. Remote stage, same command | C. Job queue and a GPU worker service |
| --- | --- | --- | --- |
| Run time | 3 h 10 min | about 40 min (estimate) | about 40 min |
| New parts to operate | 0 | 1, on only during a run | 3: queue, worker, host |
| Recovery | restart from zero | resume, lose 10 min or less | resume, plus retries |
| What it costs us | workstation blocked, one order a night | depends on host availability | the most to build and watch, for one job type |

Recommended: B. C becomes the right choice when a second kind of GPU job or a second user
appears. Nothing in B blocks moving to C.

## Structure

```mermaid
flowchart LR
  cli["Pipeline CLI<br/>(workstation)"] -->|"starts job, sends pairs file"| job["Fine-tune job<br/>(GPU host, on during a run)"]
  job -->|"checkpoint every 5 min"| store[("Object storage")]
  job -->|"model folder, scores, logs"| cli
  cli -->|"run row: state, last checkpoint"| db[("Database")]
```

## Data and contracts

- **Input.** One file of training pairs per order, exported from `pairs`, with a checksum. The
  job reads the file, never the live table.
- **Output.** The model folder, `scores.json`, and `run.json` (code version, configuration,
  input checksum).
- **Progress.** One row per run in `finetune_runs`: state (queued, running, done, failed,
  stale), last checkpoint, time of last update. Done and failed never change afterwards.

## Build stages

1. **Core.** Scope: the reference order, started by hand. The job runs on the host through the
   existing command and brings back the model and logs. About two days. Done when one run
   completes end to end.
2. **Make it right.** Checkpoints, resume, and the power-off with its check and its watchdog.
   Done when the three risk checks above pass.
3. **Extension.** The host is powered on automatically. The CLI shows the progress row.

Not planned: a queue, more than one host.

## Decisions for the owner

1. Checkpoints in object storage (recommended) or on the host's disk? No answer: object
   storage.
2. Is 0.5 points the right tolerance for "same result"? No answer: 0.5.
