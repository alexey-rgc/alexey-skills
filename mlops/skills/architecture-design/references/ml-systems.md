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
  run one of them twice and measure the spread. The comparison has to land inside it. State the
  metrics, the reference set and the tolerance before the runs, not after.
- **Output from a model below the agreed bar says so inside the file**: a field on every row,
  or the file's own metadata. A file name or a note does not travel with the data.
- **Do not build hosting around a step whose method is still being decided.** When a model, a
  labelling step or a training stage may be replaced, keep it on the simplest thing that runs
  it and name that as a risk. Infrastructure outlives the method it was built for.

## Build, publish, refresh

A model reaches production in three steps. Staging makes a new model. Production uses the
model in force. That is the whole line between them, however long a job runs. A scope, below,
is what one model serves: one product category, for example.

- **Build, on staging.** Train or fine-tune once, with the code on `main`, on a snapshot of
  production's data. Then run the model over everything it will serve and check the result
  (below). A build ends in one bundle with an identifier that is never reused: the model, its
  outputs, the result of its checks, and the record of what made it (code version, snapshot,
  configuration).
- **Publish.** A build whose checks are green goes live by itself: production takes the
  bundle from the exchange folder, checks it on entry and switches the model in force. The
  owner is told. A build with a red check does not go live: the owner is told, and decides.
- **The bundle it replaces is kept.** Switching back to it is one action, and it is how a
  model is withdrawn. Outputs keep the record of which model made them.
- **Refresh, in production.** Inference with the model in force, over what was added, changed
  or removed. It never trains.
- **Say when a refresh becomes a new build**: a new scope, any change to the model, a prompt
  or a frozen rule such as the split, or the known cases failing on refreshed output. Without
  that line, refreshes turn into retraining in production.
- **Not every training run is a build.** A run that only answers a question belongs to an
  experiment ([experiments.md](experiments.md)) and never goes to production.
- **Review verdicts are made in production only.** Labels made to train or score a model are
  made on staging. Replies bought from a paid model during a build travel in the bundle,
  because they cannot be rebuilt cheaply.

### Checking a model

A method is the recipe: the base model, the training code and the settings. A change that
alters what the model learns makes a new method. A fix that does not, such as a faster data
loader, leaves the method as it is. Every scope
built with the same method varies by chance in the same way, so the costly measuring is done
once, when the method is adopted, and each build after that is checked cheaply against it.

**Once, when a method is adopted.** This is the end of the experiment that proposed it:

1. Train the new method twice on one scope. The difference between the two runs is the
   spread: how much a result moves by chance alone.
2. Score the model against silver labels: labels made by two judge models, kept only where
   the two agree.
3. Compare with the method in use, on the same data.
4. The owner approves the method. With it they set a floor for each number a build reports,
   no tighter than the spread allows, and the most one build may spend.

These are written into the method's settings, a file under `config/`. They need no labels
made by people. Where a
project has such labels, the judges are scored against them once and the result is noted.

**Every build.** Trained once, then:

| Check | Green when |
| --- | --- |
| Behaviour tests and known cases, run on the new model | All pass |
| Score against the silver labels, which the build makes for the scope inside its cap | At or above the method's floor |
| Agreement with the scope's previous model | At or above the method's floor. Skipped when the scope has no previous model |
| Spend | Under the method's cap. The build stops when it reaches it |

All green: the model goes live and the owner is told. Anything red: it does not, and the
owner is told which check and by how much.

### A new scope on a settled method

The common case. One action from a person, the merge, then nothing unless a check is red.

1. Open a pull request that adds the scope's settings, a file under `config/` that names the
   method. Its checks run on fake data. Merge it.
2. A task in production sees a scope whose settings have no matching model in force. It takes
   in the scope's data and puts a snapshot in the exchange folder. It runs no inference for
   the scope yet.
3. A task in staging sees the new snapshot, builds the scope's model and checks it.
4. Green: production takes the bundle and switches the model on for the scope.
5. The next refresh covers what arrived since the snapshot.

No approval is asked for along the way: the owner approved the method and the cap per build
when the method was adopted.

### A new method

1. An experiment, on its own branch, on staging's data ([experiments.md](experiments.md)).
2. It ends with the four steps under "Once, when a method is adopted".
3. The code is merged like any change. It must still run the models in force, which were
   made by the old method: the old way of loading or calling a model stays until no model in
   force needs it, listed as temporary code ([changing-a-system.md](changing-a-system.md)).
4. A scope moves to the new method when a pull request changes the method named in its
   settings. That is the same trigger as a new scope: its settings no longer match its model
   in force, so it is rebuilt, and the new model goes live when its checks are green. Scopes
   move one at a time.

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
