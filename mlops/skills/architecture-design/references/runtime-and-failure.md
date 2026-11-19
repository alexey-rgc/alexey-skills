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
  role. An experiment receives only its scoped run access.
- **A secret is referred to by its name and where it lives**. Its value is
  never written, printed, committed or asked for. An example file lists variable names only.
- **Starting costly work requires a credential, checked at the trigger**.
  Static secrets are enough to begin with.

## Environments

| | Preview | Staging | Production |
| --- | --- | --- | --- |
| Data | Fake | A copy of real data | Live |
| What happens there | Tests. Each pull request gets its own copy | Models are trained and experiments run | The live code and the live models run. It never trains |
| Code it runs | The pull request's branch | `main`. An experiment brings its own code, as a script on a host of its own | `main` |

- **Only `main` feeds releases.** Follow the project's branch and merge policy. A retained experiment branch records research. For a batch ML project, staging is its training and evaluation environment. Projects that only serve an app can use preview and production.
- **A change on `main` authorizes the deploy.** The migration profile requires an up-to-date PR and a whole-system check on synthetic data before merge. Apply compatible migrations before dependent code. Observe the live revisions in every configured environment after rollout, including the active and loaded bundle when serving models. Record differences and alert the operator. Keep rollback compatible with the deployed schema.
- **A model goes live by a build that passed its checks** ([ml-systems.md](ml-systems.md)),
  never through a branch.
- **Staging runs two kinds of work: builds and experiments.** A build trains a model for
  production, with the code on `main`. An experiment answers a question, with the code on its
  own branch, and nothing it makes goes to production ([experiments.md](experiments.md)).
  They run side by side: each has its own hardware, reads the data copy without changing it,
  and writes under its own run identifier.
- **A big change that needs real data before it is merged is run as an experiment**, as a
  script against a snapshot. There is no other way to put unmerged code in front of real data.
- **Staging is not a lesser environment.** It holds real data, spends real money and makes
  things that cannot be rebuilt cheaply. Access, backups and the one path for spending hold
  there as in production.
- **Production and staging never read each other's database.** They pass two kinds of file
  through an independent exchange project. Experiments have a separate results prefix there. Production puts
  in a copy of its data (a snapshot). Staging puts in a finished model with its record (a
  bundle). Each file has an identifier that is never reused, and a hash. Each workload has a scoped
  identity for its operation. Experiments receive read access to a single snapshot and write access to a run-specific results prefix. Only trusted builds publish eligible candidates. Only the production importer can activate them.
- A signed download link expires within an hour. Assign downloaded snapshots and their derivatives a deletion date, keep them outside Git and remove them from local storage on expiry.
- Preview uses synthetic data and budgeted CI infrastructure. Keep model and GPU credentials out of automatic tests.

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
