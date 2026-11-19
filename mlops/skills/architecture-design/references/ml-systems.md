# Systems with models

Read this when the design trains, fine-tunes, publishes or serves a model, buys answers from a
paid model, or stores human judgements.

These systems fail quietly more often than they crash. A different model, a changed prompt or a
mixed input gives output that looks fine. The points below are where that happens.

## Models

- **The model in force is recorded where every runner reads it.** Which checkpoint, classifier
  or prompt version an order or a category uses is a row or a file in the shared store, named
  by an identifier that never changes meaning. A choice recorded on one machine makes every
  other machine use something else without saying so.
- **The training environment comes from the repository's lock file**, on every machine that
  trains. Each model records what produced it: code version, configuration, input identifiers,
  library versions, hardware and driver. Without that, two hosts give two models and nothing
  shows why.
- **"Same result" is a tolerance on a reference set.** Training does not repeat to the last
  digit, even on one machine. Before comparing a new host, library or method with the old one,
  run the old one twice and measure the spread. The comparison has to land inside it. State the
  metrics, the reference set and the tolerance before the runs, not after.
- **Output from a model below the agreed bar says so inside the file**: a field on every row,
  or the file's own metadata. A file name or a note does not travel with the data.
- **Do not build hosting around a step whose method is still being decided.** When a model, a
  labelling step or a training stage may be replaced, keep it on the simplest thing that runs
  it and name that as a risk. Infrastructure outlives the method it was built for.

## Build, publish, refresh

A model reaches production through three kinds of run. The line between staging and
production is making a new model against using the model in force. It is not how long a job
runs. A project with no model uses staging only for trials of major changes.

Not every training run is a build. A run that only answers a question is an exploratory run
and belongs to an experiment ([experiments.md](experiments.md)): it needs no full pass, makes
no bundle and can never be published.

- **Build, on staging.** From the released commit of `main`: train or fine-tune, then run the full pass
  over the scope the model serves, on a snapshot exported from production. A model is judged
  by the outputs of that pass, so the pass is the verification. A build ends in one bundle
  with an identifier that is never reused: the model, the outputs, the gate sheet, and the
  record of what made them (code version, snapshot, configuration).
- **Configuration and code first, then the build.** A new scope's configuration, and any code
  it needs, are merged and released before its build starts. Production then takes in the
  scope's data, so the snapshot holds it, and refuses to run inference for the scope until a
  model is published for it. Because the build runs from the released commit, what built a
  bundle is always released code, and publishing never waits on a merge.
- **Released code runs every model in force.** Code that changes how a model is loaded or
  called keeps the old way until no model in force needs it, so a new method can be released
  first and then replace the models one scope at a time. The old way is temporary code, with
  the condition for removing it ([changing-a-system.md](changing-a-system.md)).
- **Publish.** The owner approves the bundle on its gate sheet. Production then imports it
  through its own entry check and switches the model in force. Staging never writes into
  production. What was verified is what is published: the full pass is not run a second time.
- **The bundle it replaces stays imported.** Switching back to it is the same recorded change
  as publishing, and it is how a published model is withdrawn. Outputs made under a withdrawn
  model keep the record of which model made them.
- **Refresh, in production.** Inference with the model in force, over what was added, changed
  or removed. It never trains. What arrived in production between the snapshot and the
  publishing is picked up by the first refresh.
- **Say when a refresh becomes a new build**: a new scope, any change to the model, a prompt
  or a frozen rule such as the split, or the known cases failing on refreshed output. Without
  that line, refreshes turn into retraining in production.
- **Review verdicts are made in production only**, after publishing, and reach staging in the
  next snapshot. Labels made to train or score a model are an input to a build and are made
  on staging. Replies bought from a paid model during a build travel in the bundle, because
  they cannot be rebuilt cheaply.

### The gate sheet

The gate sheet is what the owner reads to approve a bundle. It needs no data labelled by
people, and no reading of samples.

| On the sheet | What it is | Blocks publishing |
| --- | --- | --- |
| Behaviour tests and known cases | Run on the candidate, on the snapshot | Yes, when one fails |
| Silver labels | The candidate scored against labels made by two independent judge models, kept only where the two agree | No: a number for the owner |
| Agreement with the model in force | How often the two give the same answer on the same snapshot, and how the spread of answers moved | No: a number for the owner |
| Spread | The build run twice, and the difference between the two runs | No: it says how much of any difference above is noise |

- A scope with no model in force is compared with the model the build started from.
- A judge model is unverified until it has been compared with labels a person made. Where a
  project has such a sample, the sheet states the judges' error on it. Where it has none,
  the sheet says so.
- A difference smaller than the spread is not a difference.

### A new scope on a settled model

The common case, and it should stay this short. Three stops for the owner, each one
decision: the pull request, the start of the build (which is the approval of what it spends)
and the gate sheet. Nothing else waits for a person.

1. Add the scope's configuration on a branch and open a pull request. Preview tests it on
   invented data with a stand-in model.
2. Merge. The release check passes and the commit is released. Production knows the scope
   and refuses it, and everything else runs as before.
3. The owner starts the build for the scope, with its cost estimate. That one start has
   production put out a snapshot, carries the link to staging and runs the build there, from
   the released commit. It ends in a bundle on staging's shelf.
4. The owner reads the gate sheet and approves.
5. That approval carries the bundle's link to production, which imports it and switches the
   model in force for the scope.
6. The first refresh picks up what arrived since the snapshot.

Other builds and experiments on staging do not wait for this one and it does not wait for
them ([runtime-and-failure.md](runtime-and-failure.md), Environments).

## Bought answers and human judgements

- **Replies from a paid model are a source of truth**, stored with the exact request that
  produced them: the prompt, the configuration version and the model. Labels can be rebuilt
  from stored replies. They cannot be rebuilt from today's prompt, which has changed since.
- **Human judgements cannot be rebuilt at all.** The store only takes additions. Who judged is
  a field with a fixed set of kinds (a person, an agent), not a name typed in. Each judgement
  records what the reviewer was shown: the item, the candidate and the version. A verdict
  carried forward without that ends up endorsing something the reviewer never saw.

## Runs

- **A stage that joins several inputs checks that they belong together**: the same snapshot,
  the same catalogue build, the same configuration version. Each input being the newest of its
  kind proves nothing. A mixed join produces a table that looks complete and is wrong.
- **Rented GPU hardware is powered off by the job that powered it on.** That job owns the
  machine and powers it off when it ends, whether it succeeded or failed. A scheduled watchdog
  powers off any machine with no live job. Each of the two then asks the provider whether the
  machine is off, and reports it when it is not: a power-off that was only requested is not a
  machine that stopped. This is part of the one path for paid hardware and it runs every time,
  so it is not a fallback. A machine that only a laptop can stop bills for as long as the
  laptop sleeps.
