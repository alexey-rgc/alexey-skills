---
name: tech-stack
description: >-
  The default technical stack and repository layout for MLOps projects. Use when choosing or
  proposing a language, framework, database, host, job runner, GPU provider, model provider or
  library for new work, when starting or laying out a new repository (it carries copy-ready
  templates for a monorepo, a single-app repository and a one-off), when setting up a
  project's environments and branches (preview, staging, production), when choosing a test
  tool or setting up the test pipeline, or when a design names a product. It says which product to
  reach for, when, how the repository is laid out, which tool tests each stage, and what is
  not used.
---

# Tech stack

**The owner**, throughout this skill, is the person who actively maintains and works on the
project.

## The need picks the pieces

A project carries only what its needs call for.

| The project needs | Reach for |
| --- | --- |
| A web app people use | Next.js (App Router) on Vercel, Tailwind 4, and RGC UI (`@rgc-labs/ui`) for the components. A plain shadcn component only in an extra case, with the owner's approval |
| Pages people only read | A static site: plain HTML, CSS and a little JavaScript on Vercel, no Next.js |
| A desktop app | Tauri 2 in `apps/desktop` (Vite and React front end, thin Rust shell) |
| A phone app | Expo with EAS in `apps/mobile`, or the web app installed as a PWA |
| A database, sign-in, stored files, live updates | Supabase: Postgres, Auth, Storage, Realtime, row-level security |
| Work made of separate steps that are tracked and run on their own | Trigger.dev, one task per step |
| Python | uv with one workspace and one lockfile; ruff, pyright and pytest; Python newer than 3.12.6 (3.11 for code run as a task step) |
| GPU work | A service on its own GPU host, over HTTPS behind a bearer token, driven by a Trigger.dev task |
| Training and evaluation metrics | TensorBoard |
| Large or loosely structured data that needs quick access | Parquet files read through DuckDB |
| A command line | Typer with Rich for a simple one; TypeScript when it is a product of its own |
| To call a hosted model | The Vercel AI SDK through OpenRouter, in one package (`packages/ai`), limits set in code |
| Agents with memory, approvals, several agents, or live scoring | Mastra, and only then |
| A record of model calls | Langfuse Cloud (EU), opt-in |

## Every project, whatever it is

| What | Rule |
| --- | --- |
| Package manager and runtime | pnpm 11 and Node 24, pinned exactly |
| Versions | Every dependency at one exact version; a monthly pull request moves them |
| Repository | One GitHub repository. Every change reaches `main` through a pull request, a major one through `staging` first (see Environments). Every platform deploys from GitHub; nobody deploys by hand |
| Checks | Four stages on GitHub Actions: unit on every push, integration and deployment on every pull request, data, ML and end to end nightly, and paid tests only when the owner starts them. The tools for each are under Testing, below |
| Secrets and variables | Platforms hold the values. Env files sit at the repository root only: `.env.example` (names, committed) and the ignored `.env.local`, `.env.staging`, `.env.live`. Preview has no file: its values live on the platforms and in GitHub only. A pre-commit scan catches credentials |
| Project record | `rgc-engineering.yaml` at the root. A choice that differs per project (the GPU provider, for one) goes under `choices` |
| Design docs and decisions | `docs/design/` for design docs, `docs/decisions/` for decision records, one file per decision, as the `architecture-design` and `frontend` skills lay them out. A choice that is hard to reverse has its reasons in a decision record; `choices` holds only its current value |

## Environments

Every project except a one-off has three, told apart by what they do.

| | Preview | Staging | Production |
| --- | --- | --- | --- |
| Does | Proves the code | Makes and proves: training, fine-tuning, a major change tried whole | Runs what is proven: intake, inference, review, delivery |
| Branch | Each pull request, and `test`, which follows `main` | `staging` | `main` |
| Supabase | The test project: mock data and mock models | Its own project: real data, from a snapshot that production exports | Its own project: real, live data |
| Vercel | Preview | A custom environment that tracks `staging` | Production |
| Trigger.dev | Preview branches | Staging | Prod |
| Spending | None, except the paid test run the owner starts | Authorised, per run | Authorised, for inference |

- **Preview is the test environment.** Every preview reads the test project, so nothing
  outside staging and production sees real data or spends money. The nightly run moves `test`
  to `main`, deploys it on both platforms, and runs the end-to-end tests against it.
- **Staging is not a lesser environment.** It holds real data, spends real money and makes
  what cannot be rebuilt cheaply. Production's rules hold there in full: access, backups, the
  one path for spending. No test points at it. It does one thing at a time: nothing is
  deployed to it while a training run is live.
- **Code moves by merge, a model by publishing.** A major change, which is what
  `architecture-design` sizes as architecture work, goes to `staging` first and then to
  `main`. A model is built on staging and published to production, as that skill describes.
  Production never trains.
- **Each environment keeps its own database.** Data crosses as files: production exports a
  snapshot, and staging reads the file, never production's live tables.
- On a Vercel plan without custom environments, staging is the `staging` branch deployed as a
  preview, with variables scoped to that branch. Trigger.dev's free plan has no preview
  branches.
- A standard that keeps one shared preview database filled from real data is departed from
  here. Record that under `divergences` in `rgc-engineering.yaml`.

## Layout

The size of the work picks the layout.

| The repository is | Layout |
| --- | --- |
| A one-off: single use or a single need | One `src/` and one `scripts/` at the root. No `apps/`, no `packages/` |
| One app, Python or TypeScript, and nothing beside it | The app at the root with one entry point. TypeScript: the Next.js app, shared code in `lib/`. Python: one package under `src/<name>/`. `scripts/` beside it for what is run by hand |
| Several programs that run on different servers or in different places, for different purposes | A monorepo of `apps/`, `sidecars/` and `packages/`, below |

### The monorepo

Rough shape for an MLOps project, which typically needs a web app to watch and control runs, a
command line, a pipeline of tracked steps, GPU training, GPU inference, and a served model. A
project keeps only the folders it needs.

```
<project>/
├── apps/                 what people use: one entry point each
│   ├── web/              Next.js: watch runs, start and stop them, review results
│   └── cli/              the command line
├── sidecars/             everything deployed outside Vercel: one entry point each
│   ├── trigger/          Trigger.dev tasks: one per pipeline step, the GPU host
│   │                     power-on and power-off, the watchdog
│   ├── pipeline/         Python stage code that the tasks run as steps
│   ├── gpu-train/        training and fine-tuning service on the GPU host
│   ├── gpu-infer/        batch embedding and prediction, or a self-hosted model,
│   │                     on the GPU host
│   └── serve/            serves a trained model over HTTP
├── packages/             shared code: no entry points
│   ├── db/               the Supabase clients (TypeScript, and Python in python/)
│   ├── ai/               hosted model calls through OpenRouter
│   ├── contracts/        record shapes shared by Python and TypeScript
│   ├── config/           loads config/ into typed records
│   ├── storage/          Parquet files, checkpoints and artifacts in buckets
│   ├── logging/          events, the TensorBoard sink
│   └── gpu/              host power, health checks, the provider clients
├── supabase/             migrations
├── config/               policy as YAML
├── experiments/          one folder per experiment
├── docs/                 design docs in design/, decision records in decisions/
├── scripts/              what is run by hand or by the test pipeline, the script that
│                         rebuilds the test project among them
├── tests/                what runs against the test project; small tests sit beside
│                         each app, sidecar and package, in its own tests/unit/
├── .github/workflows/    the test pipeline: one file per stage
├── package.json  pnpm-workspace.yaml  turbo.json
├── pyproject.toml  uv.lock
└── rgc-engineering.yaml
```

- Turborepo runs the workspace. pnpm holds the TypeScript members, one uv workspace holds the
  Python members.
- **One entry point per app and per sidecar.** A second entry point is a second app.
- `apps/` is for what people use. Anything deployed outside Vercel is a sidecar: Trigger.dev's
  tasks, Python that runs, a service of its own, a GPU service.
- Each Python sidecar has a `pyproject.toml` and a two-line `package.json` whose scripts call
  `uv run`, so Turborepo can run it. Python that several programs import lives in `packages/`.
- Each sidecar carries its description: where it deploys, how it starts, whether it runs
  locally, and its health check.
- Supabase migrations live in the root `supabase/`, not in a package.

### Starting a repository

`templates/`, beside this file, holds one ready-to-copy starting point per layout. Copy the
folder's contents, hidden files included, into the new repository, then follow the `README.md`
that comes with it.

| Layout | Template | What it holds |
| --- | --- | --- |
| One-off | `templates/one-off/` | A short `src/`, an empty `scripts/`, uv. Its `.gitignore` leaves out only what tools create: everything else in the repository is committed |
| One Python app | `templates/single-app-python/` | One package under `src/` with one entry point, a unit test, an empty `scripts/`, uv, ruff, pyright, pytest, and the four pipeline files |
| One TypeScript app | `templates/single-app-typescript/` | The root files that go around a Next.js app made with `create-next-app`, an empty `scripts/`, and the four pipeline files |
| Monorepo | `templates/monorepo/` | The tree above: root configuration for pnpm, Turborepo, Biome and uv, a described folder for every app, sidecar and package, one worked Python sidecar (`sidecars/pipeline/`) to copy the pattern from, and the four pipeline files |

Each template's `tests/README.md` gives the tests folders in outline, and its
`.github/workflows/` holds one file per stage. Only `push.yml` works on a new repository. The
other three need the test project, so a new repository leaves them out until it has one.

```bash
cp -R <this skill's folder>/templates/monorepo/. <new repository>/
```

The `/.` at the end of the source copies the hidden files too (`.gitignore`, `.env.example`).
After copying, rename the placeholders the template's `README.md` lists, delete the folders
the project does not need, and commit the lockfiles the first install writes.

## Where a piece of work runs

Try these in order and take the first that can carry the work. Each costs more than the one
before it.

1. **In the app**: a Server Action, `after()` for a side effect that may be lost, Vercel Cron for
   a small schedule that is safe to run twice.
2. **In a Trigger.dev task.** This is the standard for any work made of separate steps that need
   to be tracked and run on their own. The same task runs locally or on a hosted VM. Use one
   when the work may approach the function time limit, must survive a crash or a deploy, waits
   on a person or a webhook, needs Python or native binaries or more than 2 vCPU or 4 GB, needs
   concurrency control, is watched by users, or costs money if it runs twice.
3. **In a task with extra code**: Python run as a step of the task through Trigger.dev's Python
   extension. Nothing more to host. Deployed, that code runs on Python 3.11 (see Python below).
4. **A service of its own**: only for a process that must run all the time.
5. **A GPU host**, under the rules below.

A simple pipeline that does not need its steps tracked may run from its own command line,
without Trigger.dev. It still records its metrics in TensorBoard.

## GPU work

- **Provider.** A per-project choice, recorded under `choices` in `rgc-engineering.yaml`.
  Depending on availability it is currently Nebius or Scaleway.
- **Training runs on staging.** Training and fine-tuning are builds, and a build runs in the
  staging environment. In production a GPU host runs only inference with the model in force.
- **Calls.** Each GPU service is its own sidecar, reached over HTTPS behind a bearer token. No
  SSH tunnel from a task to the host. This holds for long training on several GPUs too.
- **Power.** The task that powers a host on owns it and powers it off when its job ends. A
  scheduled watchdog task powers off any host with no live job and cleans up orphaned jobs.
  Each of the two then asks the provider whether the host is off, and reports it when it is
  not: a power-off that was only requested does not count. A model the app calls is served in
  a set window, opened and closed by a scheduled task.
- **Spend.** Every action that costs money sits behind an explicit switch that is off by
  default.
- **Progress.** A job that can run over a minute writes its progress to database rows. Shorter
  jobs stream.
- **Checkpoints and backups.** Every GPU job saves its training state at regular intervals
  (weights, optimiser, schedule, step, and whatever else a resume needs) and copies it off the
  host to a bucket. A run must survive a crash, or the host being reclaimed or wiped, and
  resume from its last checkpoint instead of starting again.

## Data

### Where data lives

- **Postgres, in Supabase**, for tabular, structured data: what people read and edit, run and
  job state, progress.
- **Parquet read through DuckDB** for data that is less structured and needs quick access:
  large derived tables, rankings, embeddings.
- **Files go in Supabase Storage first**, through its S3-compatible buckets: Parquet files,
  checkpoints, artifacts.

### Access

- Two tiers. Operators are the owner and the project's own programs (tasks, Python steps, GPU
  services): they have the same access everywhere, the person through the `owner` role and
  the programs through the secret key. Everyone else gets what the row-level security policies
  for their role allow. No key, grant or policy is made for one person or one outside system.
- Every read and write of a row goes through a Supabase client, as an identity that Supabase
  Auth issued or with a Supabase key. No Postgres connection string in application code and no
  direct connection to the rows.
- Sign-in is Supabase Auth.
- Row-level security is on for every table. The browser reads and writes rows directly, as the
  signed-in user. Anything that needs a secret or a check goes through a Server Action.
- Code with no user behind it (a task, a Python step, a GPU service) uses the Supabase client
  with the secret key, in server-only files. An import check keeps that client out of anything
  shipped to a browser.
- Keys are the publishable and the secret key, never the legacy `anon` and `service_role`.
- The clients live in `packages/db`, each with a stated identity: browser session, Next.js
  server session, Node, the service client, and Python in `packages/db/python`.
- Roles live in the app's own `access` schema (`access.user_roles`, one role per person),
  never in the auth provider's schema. The `frontend` skill has the migration and the policies.
- In the browser: one hook per model on SWR with Supabase Cache Helpers, and a separate
  `use<Model>Actions` hook for writes.
- A schema change is a migration file merged through GitHub. That is the only path that
  touches Postgres directly.
- Local development uses a Supabase stack of your own, through Supbuddy. `.env.local` never
  points at a hosted project.

## Python

- **Version**: newer than 3.12.6 (`requires-python = ">3.12.6"`).
- **The one exception: Python run as a step of a Trigger.dev task.** Deployed, it runs on the
  Python that Trigger.dev's Python extension installs in the task image. That is Debian 12's
  `python3`, which is 3.11, and the extension has no setting for the version (read in its source
  at 4.7.3 and 4.8.5; check again when Trigger.dev is upgraded). So step code is written for
  3.11: `requires-python = ">=3.11"` and ruff's `target-version = "py311"`. Locally it still
  runs on the workspace's Python. Work that needs a newer Python runs as a service of its own
  and the task calls it.
- **Tooling**: uv, ruff, pyright, pytest.
- **Model and data libraries**, the primary set: PyTorch, sentence-transformers, scikit-learn,
  Optuna, pandas, NumPy, PyArrow. When the work needs another library, propose it and say what
  it adds.
- **HTTP services** (a GPU service, a served model): FastAPI with uvicorn.

## The command line

Pick by how much the command line matters to the project.

- **A simple pipeline** that needs little from its command line: Typer with Rich, in Python,
  beside the pipeline code. Keep it thin.
- **A command line that is a product of its own**, used heavily to control the application
  beside a web app or other entry points: write it in TypeScript in `apps/cli`, on the same
  packages as the web app.

## Testing

The `testing-principles` skill says what to test, what each stage is for and how the folders
are laid out. This is the kit. There are four stages: unit; integration and deployment; data,
ML and end to end; and the same, paid. Each row below is one kind of test, with the stage it
runs in.

| Kind of test | Its stage runs | Python | TypeScript |
| --- | --- | --- | --- |
| Unit | Every push | ruff, pyright, pytest | Biome, `tsc`, Vitest |
| Integration | Every pull request | pytest with the Supabase client from `packages/db/python`, against the test project | Vitest with the clients from `packages/db`, against the test project |
| Deployment | Every pull request | The Supabase CLI applies the migrations to the test project; pytest checks the schema and that access rules refuse | Playwright: one smoke journey against the pull request's preview |
| Data | Nightly | Table data: constraints in the migrations, and pytest querying the test project through the Supabase client, as production reads it. Parquet: pytest with DuckDB queries. Each query counts the rows that break one expectation | |
| ML | Nightly | pytest with PyTorch on a CPU for training checks and model behaviour; quality numbers go to TensorBoard. A prompt or an LLM step: pytest over a file of cases, graded by code | |
| End to end | Nightly | pytest starts the Trigger.dev tasks through its API, waits for the run and reads what it stored | Playwright: the main journeys against the `test` branch's preview |

- **Runner.** GitHub Actions, one workflow file per stage: `push`, `pull-request`, `nightly`
  and `nightly-paid`. Trigger.dev is what the end-to-end tests drive. It does not run the
  checks.
- **The test project.** The preview environment's Supabase project: used only by tests and by
  the previews of pull requests, with its own Storage bucket, filled from the repository with
  mock data and mock models. Every stage after unit runs against it, from the pipeline. The
  end-to-end tests run against the `test` branch: its preview deployment on Vercel and its
  preview branch on Trigger.dev.
- **Its settings.** GitHub variables and secrets named `TEST_*`, and the platforms' preview
  variables. There is no `.env.test` and no `.env.preview`, and no laptop points at the test
  project.
- **Paid tests.** A test that costs money carries pytest's `paid` marker and is skipped by
  default. It runs only from the `nightly-paid` workflow, which has no schedule: the owner
  starts it by hand, after the run's tests and an estimate of their cost have been announced.
  The workflow asks for that estimate when it is started. No other workflow holds a credential for a paid service; there, a
  hand-written fake behind `packages/ai` and `packages/gpu` answers instead.
- **Boundary checks.** The `testing-principles` skill says what is checked. The tools:
  - Imports, Python: ruff's `banned-api` rule (TID251), with `per-file-ignores` for the one
    folder that may import, and pyright's `reportImportCycles`. uv does not stop a workspace
    member importing what another declares, so the ruff rule carries that.
  - Imports, TypeScript: Biome's `noRestrictedImports`, lifted for the one folder through
    `overrides`, with `noImportCycles` and `noUndeclaredDependencies`. pnpm does not resolve
    an import a package has not declared.
  - Server and browser: `import 'server-only'`, which fails the Next.js build.
  - Contracts: pytest and Vitest over the shared example files in `packages/contracts`.
- **Code limits.** The `functional-coding` skill says what is limited. The rules run in the
  unit stage, at each tool's own default number until a project sets its own:
  - Python, ruff: `C901` (complexity), `PLR0913` and `PLR0917` (arguments), `PLR0912`
    (branches), `FBT001` and `FBT002` (positional booleans), `ERA001` (commented-out code),
    `E722`, `BLE001` and `S110` (bare, broad and empty handlers). Name the rules with
    `select`: ruff's default set is large and changes between versions.
  - TypeScript, Biome: `noExcessiveCognitiveComplexity`, `useMaxParams` and `noExplicitAny`,
    each raised to an error.
  - No rule on the length of a file is used: a file is judged by whether it does one job.
- **Access rules.** Deployment tests in `tests/deployment/`, against the test project, whose
  seed holds one invented person per role. Each test signs in as the person who must be
  refused. The `frontend` skill says which refusals to cover. Its `run.sh` on a throwaway
  Postgres proves that skill's own template and is not a project's test.

## Tracking and watching

- **Metrics of training and evaluation**: TensorBoard, in every ML pipeline, with or without
  Trigger.dev.
- **Runs and their steps**: the Trigger.dev dashboard.
- **The apps**: the Vercel dashboard first. Sentry once a project serves clients. Better Stack
  is opt-in.

## Not used, and what is used instead

| Not this | Use |
| --- | --- |
| Vercel Workflows, Inngest, BullMQ | Trigger.dev |
| npm, Yarn, Bun | pnpm 11 |
| ESLint with Prettier; Jest (kept only in `apps/mobile`); Cypress | Biome; Vitest; Playwright |
| A GPU server that stays on; an SSH tunnel from a task to the GPU host | A host on only for a job or a serving window, reached over HTTPS |
| A schema change by hand in a dashboard, or pushed from a laptop | A migration file merged through GitHub |
| Supabase's legacy `anon` and `service_role` keys | The publishable and secret keys |
| Poetry, pip with venv | uv |
| mypy | pyright |
| Trigger.dev as the runner for the checks | GitHub Actions |
| A local database for integration, deployment, data, ML or end-to-end tests | The test project |
| A preview database filled from real data | The test project: every preview reads mock data |
| Training or fine-tuning in production | A build on staging, published to production |
| Prisma, Drizzle, or a Postgres connection string in application code | The Supabase clients in `packages/db` |
| Clerk, Auth0, Auth.js, Better Auth | Supabase Auth |
| TanStack Query | SWR with Supabase Cache Helpers |
| A provider's own SDK, LangChain, Vercel AI Gateway, LiteLLM | The AI SDK through OpenRouter. A direct call only for a provider-only API, a self-hosted model or embeddings |
| Electron; native Swift or Kotlin | Tauri 2; Expo |
| A shared hosted development database | A local stack each |

## Companion skills

- `architecture-design`: whether the work needs a new part, a store or a contract at all, and
  what each part must do. This skill says which product does it.
- `frontend`: the screens of a web app: access and roles, the design document, RGC UI, and
  React and Next.js practice.
- `testing-principles`: what to test, the stages and the tests folder. This skill names the
  tools.
- `functional-coding`: how a function, a record and a file are written. This skill names the
  lint rules that hold its limits.
