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
- **Production's keys are held by production's own programs and nowhere else**: on no
  laptop and in no other environment. A person works in production signed in, with their
  role. Staging's keys may also be held by the people who run builds and experiments there.
- **A secret is referred to by its name and where it lives**. Its value is
  never written, printed, committed or asked for. An example file lists variable names only.
- **Starting costly work requires a credential, checked at the trigger**.
  Static secrets are enough to begin with.

## Environments

- **Three environments, told apart by what they do.** Preview is the test bench: it proves
  the code, on invented data, and spends nothing. Staging is the workshop: it makes and
  proves, on read-only copies of real data. Production runs what is proven, on live data.
- **A branch is not an environment.** A branch is a version of the code. An environment is a
  place code runs, with its own data and its own keys. The two do not map one to one:

  | Code | Preview | Staging | Production |
  | --- | --- | --- | --- |
  | A pull request's branch | Yes, automatically | Only as a trial, on loan | Never |
  | An experiment's branch | Its tests | Yes, as that experiment's runs | Never |
  | `main`, a commit just merged | Yes, for the release check | Not yet | Not yet |
  | `main`, the released commit | | Yes, for builds | Yes, and nothing else |

- **Three words, one each.** Code is *released*. A model is *published*
  ([ml-systems.md](ml-systems.md)). An experiment is *promoted* into the system
  ([experiments.md](experiments.md)). None of the three happens by merging alone.
- **Code is released after a check, not by the merge.** A merge to `main` stages the new
  version without switching to it. One thin run through the whole system passes on preview,
  and then the version is switched on. Rolling back is switching to the version before it. A
  major change also passes the broad run before it is merged. A schema change goes out with
  the merge, ahead of the code, so it must work with the code still running
  ([data-and-contracts.md](data-and-contracts.md)).
- **Staging holds three kinds of run.** A *build* makes a model for publishing, from the
  released commit of `main`. An *experiment* answers a question, from its own branch, and is never published.
  A *trial* runs a major change whole, on a branch staging is lent to. Builds and experiments
  run side by side: each records the commit it runs, reads snapshots without changing them,
  writes under its own run identifier and has its own hardware. Only a trial is exclusive,
  because it needs staging's deployed code: one at a time, started by the owner, and staging
  goes back to `main` when it ends. While staging is lent to a trial no build starts, since a
  build needs staging on released code. Experiments carry on, and a run already going finishes
  on the commit it started with.
- **Staging is not a lesser environment.** It holds real data, spends real money and makes
  things that cannot be rebuilt cheaply. Access, backups and the one path for spending hold
  there as in production. What differs is what it does, not how carefully.
- **Each environment keeps its own data store and its own keys. Data crosses as files, on a
  shelf.** Production puts out a snapshot and staging puts out a bundle. Each is one archive
  with an identifier that is never reused, a manifest and a hash, kept in the sender's own
  storage and fetched by the receiver through an expiring, read-only link. No environment
  holds another's key, none reads another's live tables, and an environment's data is written
  only by that environment.
- **Real data lives in production, in staging, and in a snapshot fetched through such a
  link.** A laptop may import a snapshot into its own local stack to check something or to
  experiment. Preview never holds real data, and no laptop holds production's key.
- **Each pull request gets its own preview database**, built from its migrations and the
  seed, so one change's schema never meets another's.
- **Nothing in preview sees real data, and nothing there spends money except a paid test
  run the owner starts.** A check that needs real data is not a preview check: it belongs to
  a build, an experiment or a trial.
- **Links between environments are carried by whoever starts the receiving run**: the owner,
  or the pipeline acting on the owner's start. A link is not a key. It opens one archive,
  read-only, for a short time.

## Knowing it works

- **Alert on what the consumer would notice**: a job is late, an output is missing, an
  output fails its check on a small set of known cases. Internal causes are for diagnosis, not
  for alerts.
- **After every run in production, record the numbers that would show it going wrong**, as
  rows a person and a program can both read: whether the output arrived and on time, the share
  of known cases still right, how far the inputs have moved from those the model was built
  on (against the reference kept in its bundle), how the scores or labels are spread, how many
  records were refused or set aside, what the run spent, and for a served model how long it
  takes to answer and how often it fails. One task writes them and one function sends the
  alerts, to one place.
- **Each of these numbers has a line it must not cross, written down before it is needed.**
  Crossing it alerts the owner. Crossing the line for the known cases also turns a refresh
  into a new build ([ml-systems.md](ml-systems.md)).
