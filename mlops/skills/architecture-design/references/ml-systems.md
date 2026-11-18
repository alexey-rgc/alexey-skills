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
runs. A project with no model uses staging only for major changes.

- **Build, on staging.** Train or fine-tune, then run the full pass over the scope the model
  serves, on a snapshot exported from production. A model is judged by the outputs of that
  pass, so the pass is the verification. A build ends in one bundle with an identifier that is
  never reused: the model, the outputs, and the record of what made them (code version,
  snapshot, configuration, scores).
- **Publish.** The owner approves the bundle. Production then imports it through its own entry
  check and switches the model in force. Staging never writes into production. What was
  verified is what is published: the full pass is not run a second time.
- **Publishing is refused unless the code version that built the bundle is on the production
  branch.** Merge the scope's configuration and any code first, then publish. A rebuild on
  unchanged code and configuration needs no branch: only the bundle crosses.
- **Refresh, in production.** Inference with the model in force, over what was added, changed
  or removed. It never trains. What arrived in production between the snapshot and the
  publishing is picked up by the first refresh.
- **Say when a refresh becomes a new build**: a new scope, any change to the model, a prompt
  or a frozen rule such as the split, or the known cases failing on refreshed output. Without
  that line, refreshes turn into retraining in production.
- **Human judgements are made in production only**, after publishing. Replies bought from a
  paid model during a build travel in the bundle, because they cannot be rebuilt cheaply.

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
