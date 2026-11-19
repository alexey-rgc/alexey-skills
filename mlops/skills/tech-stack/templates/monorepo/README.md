# my-project

One line on what this project does and who uses it.

## After copying this template

1. Replace `my-project` in `package.json`, `AGENTS.md` and this file.
2. Delete the folders under `apps/`, `sidecars/` and `packages/` that the project does not need.
3. Install, then commit the two lockfiles the install writes (`pnpm-lock.yaml`, `uv.lock`):
   `pnpm install` and `pnpm py:sync`.
4. Create the Next.js app in `apps/web/` and the Trigger.dev project in `sidecars/trigger/`.
5. For each new Python sidecar, copy the pattern of `sidecars/pipeline/` and add its folder to
   `members` in the root `pyproject.toml`. Every member keeps `requires-python = "==3.11.*"`.
6. Fill in `rgc-engineering.yaml` and trim `.env.example` to the names the code reads.
7. Keep `.github/workflows/push.yml`. Delete `pull-request.yml`, `release.yml`, `nightly.yml`,
   `nightly-paid.yml` and `handover.yml` until the project has its preview environment
   (Supabase branching switched on for the repository, with a lasting branch for `test`), then
   bring each back from the template with the first test of its stage. Until `release.yml` is
   back, a merge goes live by the platforms' defaults, so bring it back before anything in
   production is worth protecting. They call three scripts the project writes. `scripts/test_environment.py`: `branch` waits for a pull request's database branch
   and hands its URL and keys to the job, `rebuild` empties the `test` database, applies the
   migrations and loads `tests/seed/`, and `deploy` moves the `test` branch to a commit and
   waits for its preview deployments. `scripts/release.py`: `stage` deploys a commit without
   switching to it, `switch` switches it on, `rollback` switches back to the version before,
   and `staging <ref>` deploys a commit to staging. `scripts/handover.py`: `build` has
   production put out a snapshot and starts a scope's build on staging, `publish` has
   production import an approved bundle, and `withdraw` switches a scope back.
8. Delete this section.

## Layout

```
apps/          what people use: one entry point each
  web/         the web app
  cli/         the command line
sidecars/      everything deployed outside Vercel: one entry point each
  trigger/     Trigger.dev tasks
  pipeline/    Python stage code the tasks run as steps
  gpu-train/   training and fine-tuning service on the GPU host
  gpu-infer/   batch embedding and prediction on the GPU host
  serve/       serves a trained model over HTTP
packages/      shared code: no entry points
supabase/      migrations
config/        policy as YAML
experiments/   one folder per experiment, laid out in experiments/README.md
docs/          design docs in design/, decision records in decisions/
scripts/       what is run by hand or by the test pipeline
tests/         what runs against the preview environment; small tests sit beside each app,
               sidecar and package, in its own tests/unit/
```

## Commands

| Command | What it does |
| --- | --- |
| `pnpm install` | Installs the TypeScript workspace |
| `pnpm py:sync` | Installs the Python workspace into `.venv/` |
| `pnpm dev` | Starts everything that runs locally |
| `pnpm lint`, `pnpm typecheck` | Lint and type check for the TypeScript code |
| `pnpm lint:py`, `pnpm typecheck:py` | ruff and pyright over the Python code |
| `pnpm test` | Every part's unit tests, TypeScript and Python: the one stage that runs on a laptop |
| `pnpm test:deployment`, `pnpm test:integration`, `pnpm test:release`, `pnpm test:nightly`, `pnpm test:paid` | The stages after unit, laid out in [tests/README.md](tests/README.md). The pipeline runs them, against the preview environment |
