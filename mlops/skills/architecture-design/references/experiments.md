# Experiments: the exploratory lane

Read this when starting, running or promoting an experiment, a prototype or a spike, and when
a rule in any of the companion skills seems to stand in an experiment's way.

An experiment answers a question, and most are thrown away. The rules that protect a system
would only slow one down, so an experiment runs under fewer of them. This file is the one
definition of that lane. `tech-stack`, `testing-principles` and `functional-coding` point here
and do not restate it.

## Where it lives

- **One folder per experiment, `experiments/<name>/`, on its own branch** (`dev/<name>` where
  the project has no naming of its own). The branch is kept as the record when the experiment
  ends, whether or not anything is promoted. A one-off repository is one experiment and
  follows the same rules.
- **Its own `pyproject.toml` and lockfile**, outside the system's workspace, so what it
  installs never touches the system's lockfile. It may import the system's packages.
- **A library the stack does not name may be added at once.** Tell the owner in one line when
  adding it: what it is and what it adds. The experiment does not wait for an answer. The
  library enters the system only with the owner's approval, at promotion.

## What is relaxed

- No design doc, no layers, no packages, no required tests.
- The lint limits and the type check do not run on `experiments/`. The templates leave the
  folder out of both.
- `functional-coding` is advice here, not a limit.
- Code from the system may be copied in and changed, or changed in place on the experiment's
  branch. None of it reaches `main` except through promotion.
- A training run here is an exploratory run, not a build: a script on a GPU host held for one
  session, with no service around it, no run over everything the model would serve, and no
  bundle. It never goes to production. A session is one powered-on period of one host, with
  an end time set at the start.
  Whoever runs the experiment, a person or an agent, copies its folder to the host and starts
  the script there with a run-scoped identity that can read the selected snapshot and write its own results. Only the trusted build process can publish candidates.

## What still holds

- **Real data only as a snapshot, read and never changed**: on staging, or downloaded to a
  local stack through a link that expires ([runtime-and-failure.md](runtime-and-failure.md)).
  Record a deletion date for downloaded snapshots and derived client outputs. Keep them outside Git.
- **Spending goes through the system's one path**, under a cap for the experiment that the
  owner approved once, with its charter. A host is powered on through that path. A rented host has an end time set when it is powered on, and the watchdog powers
  it off then.
- **Nothing in the system imports from an experiment**, and nothing an experiment produces is
  delivered to a client.
- **It is labelled as an experiment**, in its README.

## The charter

The folder's README is written before the first run. It is short, and every line is filled in:

| Line | What it says |
| --- | --- |
| Question | What is being found out, and what would be done differently for each answer |
| Baseline | What the result is compared with, run on the same data: the model in force by its bundle identifier, or the current method |
| Data | The snapshot identifier |
| Metric | What is measured, stated before the runs |
| Seeds | Fixed and recorded. Where results vary between runs, how many runs, and the spread |
| Split | The rule that divides the data, and the check that no test item or near-copy sits in training |
| Test data | Used for the final number only. Nothing is chosen on it: not a model, a prompt or a setting. Tuning uses the validation part |

After the runs, two more lines go in and the README is committed: the result beside the
baseline, and the decision (promote, drop, or run again with what changed). Bulky outputs stay
out of version control: in the experiment's `results/` folder, which is ignored, or in storage
under the experiment's run identifier. Metrics are logged
the way the system logs them, so the two can be compared.

## A big change tried on real data

A change to the system that needs real data before it is merged is run the same way. Its code
stays where it belongs in the system, on the change's own branch. The experiment's folder
holds only the charter and the script that runs that code against a snapshot, on a held host
or a laptop. If it works, the change is merged by its pull request like any other, and
nothing is rewritten.

## Promotion

An experiment becomes part of the system when it is rerun on a schedule, something else
depends on its output, it is deployed, or its output goes to a client. When you see that
happening, say so and ask the owner. Promotion is the owner's decision.

Promotion means rewriting the useful part into an app, a sidecar or a package, with a contract
and tests. Moving the folder is not promotion. It is sized like any other change: a method
that keeps the system's parts is a change inside the structure, and one that adds a part is
architecture work. From that point every rule applies in full: the libraries it brought are
approved or replaced, `functional-coding` and the lint limits hold, and the change is merged
like any other. An experiment that proposes a new method ends with the method's check, and
the method then replaces the models in force one scope at a time
([ml-systems.md](ml-systems.md), Checking a model).
