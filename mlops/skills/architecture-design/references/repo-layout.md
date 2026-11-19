# An approximate repository layout

Read this when laying out a repository for a system that is large enough to need modularity,
or when a prototype is being promoted into such a system.

This is a starting point to adapt, not a template to apply. Most projects need only part of
it, and a prototype needs none of it. Delete every folder that would sit empty. Do not rename
or restructure an existing repository to match this.

The folder names are the ones the `tech-stack` skill uses. That skill also holds a
ready-to-copy starting point for each size below, and says which product fills each folder.
If this file and `tech-stack` ever disagree on where something goes, `tech-stack` is right.
The tests folder follows the `testing-principles` skill, and that skill is right about
anything under `tests/`.

## Two kinds of work, kept apart

- **Prototype and one-off work** answers a question. It is flat, quick and disposable. It lives
  in one place (`experiments/`, one folder per experiment) and follows none of the structure
  below.
- **The system** is what gets run again, deployed and depended on. It gets the structure.

Experiments may import from the system's packages. Nothing in the system imports from an
experiment. An experiment does not write to shared or production data; it reads a snapshot.
What it spends on paid calls or paid hardware goes through the system's one path for that.
Each experiment carries its own `pyproject.toml`, so its libraries stay out of the system's
lockfile. The lighter rules it runs under, the charter its README holds and how it is
promoted are in [experiments.md](experiments.md).

**Promotion.** An experiment moves into the system when it is rerun on a schedule, something
else depends on its output, it is deployed, or its output goes to a client. Promotion is a
decision for the owner. It means rewriting the useful part into an app, a sidecar or a package
with a contract and tests. Moving the folder is not promotion.

## The layout

```
repo/
├── apps/                  what people use; one entry point each
│   ├── web/                 the user-facing app
│   └── cli/                 the command line
├── sidecars/              everything else that runs, deployed away from the web app;
│   │                      one entry point each
│   ├── trigger/             background job definitions: one task per pipeline step,
│   │                        GPU host power-on and power-off, the watchdog
│   ├── pipeline/            the stage code those jobs run as steps
│   ├── gpu-<workload>/      one per workload that needs its own hardware
│   │                        (gpu-train, gpu-infer)
│   └── serve/               a trained model served over HTTP
├── packages/              shared code, one concern each, no entry points; apps and
│   │                      sidecars import these, never the reverse
│   ├── contracts/           each contract defined once, as a JSON Schema file, with the
│   │                        types every language reads generated from it
│   ├── db/                  the database clients, one access entry point per runtime
│   ├── storage/             files in and out
│   ├── config/              loading and validating configuration
│   ├── logging/
│   ├── ai/                  the one path for calls to a paid model, from every language
│   └── gpu/                 host power and health checks
├── supabase/              database migrations
├── config/                what varies, as data: per source, customer, category, order;
│                          prompts, providers, workflow definitions
├── docs/
│   ├── design/              the system overview and the design docs
│   └── decisions/           one file per decision
├── scripts/               what is run by hand or by the test pipeline
├── tests/                 what runs against the test environment; small tests sit
│   │                      beside each app, sidecar and package, in its own tests/unit/
│   ├── integration/         one part through its real entry point
│   ├── deployment/          migrations applied, the deployed change starts, access refused
│   ├── data/                the pipeline over the mock data, the known cases
│   ├── ml/                  model behaviour, the split, training checks
│   ├── e2e/                 one thin run per main path, on the reference scope
│   ├── release/             the one run that must pass before a commit is released
│   └── known-cases/, seed/, support/
├── .github/workflows/     the pipeline: one file per stage, and the release
├── experiments/           one folder per experiment, each with its own pyproject.toml
│                          and a README that holds its charter; nothing imports from here
├── logs/ state/ outputs/ checkpoints/ models/     local run data, not committed
├── .env.example           variable names only, no values
└── README.md, AGENTS.md   short; they point to docs/, they do not restate it
```

The tests folder is the monorepo form from `testing-principles`: one folder per kind of test,
and a stage of the pipeline runs a folder. In a single app every kind sits under the one
`tests/`, `unit/` included.

A package used from more than one language is still one package. The TypeScript code is the
package itself and the Python code sits in a `python/` folder inside it, for example
`packages/db/python/`. A contract shared by both is defined once, in one JSON Schema file,
and both languages read types generated from it.

## What the layout expresses

- **Things that run are separate from things that are shared.** `apps/` holds what people use.
  `sidecars/` holds everything else that runs: job definitions, pipeline code, GPU services, a
  served model. Together they are the fewest deployed parts the runtimes force. `packages/`
  holds what more than one of them needs.
- **One entry point per app and per sidecar.** A second entry point is a second app or sidecar.
- **Dependencies point one way**: apps and sidecars to packages, never back. No app or sidecar
  imports another. A job that runs pipeline code starts it through its entry point.
- **What varies is data.** A new source or category is a new file under `config/`, not a
  change under `apps/`, `sidecars/` or `packages/`.
- **Infrastructure has one door.** Database, storage and queue access each live in one package.
- **Migrations sit at the root**, in `supabase/`, not inside a package. They belong to the
  database, not to any one program that reads it, and merging a migration file is the only way
  the schema changes.
- **Decisions and design sit next to the code** they govern.

## Smaller shapes

The structure grows with the system. Start with the smallest shape that fits and move up only
when the next one is forced.

| Size | Shape |
| --- | --- |
| Prototype inside a system | One folder under `experiments/`. Flat files, its own `pyproject.toml`, and a README holding its charter ([experiments.md](experiments.md)). |
| A one-off repository: single use or a single need | One `src/` and one `scripts/` at the root. Nothing else. |
| One small system: one app and nothing beside it | The app at the root with one entry point (Python: one package under `src/<name>/`; TypeScript: the app, with shared code in `lib/`). `scripts/` for what is run by hand. Then `config/`, `tests/`, `docs/decisions/` and `experiments/` as they are needed. No `apps/`, `sidecars/` or `packages/`. |
| Several programs that run in different places, for different purposes | The full layout above: `apps/`, `sidecars/` and `packages/`, keeping only the folders the system needs. |

A second program is what forces the move from the third row to the fourth: a job runner
beside the web app, a GPU service beside the pipeline. The code both need moves into
`packages/` at that point, not before.

## Folders appear with their first file

A folder is created with its first file, never ahead of it. Which product fills each folder
(the web framework, the database, the job runner, the GPU provider) is a `tech-stack` matter
and is left out here on purpose. The three names above that come from a product, `trigger/`,
`supabase/` and `.github/workflows/`, are folder names taken from that skill so the two agree.
