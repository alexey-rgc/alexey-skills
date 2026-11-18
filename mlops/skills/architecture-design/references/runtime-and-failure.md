# Runtime and failure

Read this when the design has background jobs, queues, long or GPU work, calls to other
services, configuration or secrets, or when deciding what runs in which environment.

## Fallback paths

Start here, because this is where designs written by agents grow the most unneeded structure.

- **Do not build a path that runs only when the main path has failed**. Such code is
  rarely exercised, hides bugs for years and can widen an outage. The choices that work: make
  the main path more reliable, let the caller see the error, or run both paths all the time so
  neither is special. A retry at one layer (below) is the first of these, not a fallback.
- **Never fall back from one workspace's or tenant's credential to another's**.
- **A setting that cannot be read takes the safe value**. A failed read must never
  switch a risky behaviour on. This is a default value, not a second code path, and the failed
  read is still reported. Where no value is safe because a wrong one would be a wrong answer
  (a currency, a unit, a version), refuse instead of assuming one.
- If a real case for a fallback appears, it is a decision for the owner, stated with the failure
  it serves and how that path will be exercised.

## Background work

- **Answer quickly and do slow work in the background**. A request that calls a
  model, another service or a slow query records what is wanted and returns; a job does the
  work.
- **Do not add a queue where a direct call will do**. A queue brings a backlog mode
  that has to be designed and watched.
- **For every queue, say what happens when it backs up**: the age at which a job is no
  longer worth doing, what is dropped or set aside, where failed jobs go. Watch the age of the
  oldest waiting job, not only error counts.
- **A job that runs longer than a few minutes can restart**: it saves its progress to
  durable storage and resumes from the last save. Without that, the cost of a failure grows
  with the length of the job.
- **A job that can run over a minute leaves a durable record of its progress**: what is done,
  what is left and its current state, readable by anyone after either end has restarted. A
  live stream is a convenience on top of the record, never the only source. A shorter job may
  only stream.
- **A job's status is a set of explicit states**, with end states that never change
  afterwards. Missing information is "unknown". A job is marked stale before it is declared
  lost.
- **A job runs through the same entry point and code path wherever it runs**: laptop, remote
  host or GPU box. Where it runs is a setting. Before starting, it checks what it needs and
  refuses if any of it is missing (the hardware, no other live run on the same unit of work,
  inputs unchanged since the request). When it ends, it brings back results and logs whether it
  succeeded or failed.
- **A run that did nothing does not report success**. Every job checks that it
  had the effect it was started for.

## Calls to other services

- **Every call to another service has a timeout**. A hung call holds a worker, a
  connection and memory until something else breaks.
- **Retry at exactly one layer**, with waits that grow and a cap on attempts, and
  with some randomness in the wait where many callers share the service. Retry only what is
  safe to repeat. Retries in several layers multiply load on a service that is already
  failing.
- **Separate workloads that must not starve each other**: heavy readers, batch jobs
  and the interactive app get their own pools, queues or database instances.

## Configuration and secrets

- **Everything that differs between deployments lives outside the code**, credentials
  included. The repository could be made public without leaking anything.
- **A secret is referred to by its name and where it lives**. Its value is
  never written, printed, committed or asked for. An example file lists variable names only.
- **Starting costly work requires a credential, checked at the trigger**.
  Static secrets are enough to begin with.

## Environments

- **Three environments, told apart by what they do.** Preview proves the code, on mock data,
  and spends nothing. Staging makes and proves: training, fine-tuning, and a major change
  tried whole, on real data. Production runs what is proven.
- **Staging is not a lesser environment.** It holds real data, spends real money and makes
  things that cannot be rebuilt cheaply. Every rule for production holds there. What differs
  is what it does, not how carefully.
- **Code moves by merge. A model moves by being published** ([ml-systems.md](ml-systems.md)).
  A major change reaches production through staging.
- **Each environment keeps its own data store, and data crosses between them as files.**
  Production exports a snapshot with an identifier. Staging reads the file, never production's
  live tables. An environment's data is written only by that environment.
- **Staging does one thing at a time.** Nothing is deployed to it while a long run is live.
- **Nothing outside staging and production sees real data or spends money.** A check that
  needs either is not a preview check.

## Knowing it works

- **Alert on what the consumer would notice**: a job is late, an output is missing, an
  output fails its check on a small set of known cases. Internal causes are for diagnosis, not
  for alerts.
