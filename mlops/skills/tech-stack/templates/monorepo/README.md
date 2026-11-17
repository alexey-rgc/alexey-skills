# my-project

One line on what this project does and who uses it.

## After copying this template

1. Replace `my-project` in `package.json`, `AGENTS.md` and this file.
2. Delete the folders under `apps/`, `sidecars/` and `packages/` that the project does not need.
3. Install, then commit the two lockfiles the install writes (`pnpm-lock.yaml`, `uv.lock`):
   `pnpm install` and `pnpm py:sync`.
4. Create the Next.js app in `apps/web/` and the Trigger.dev project in `sidecars/trigger/`.
5. For each new Python sidecar, copy the pattern of `sidecars/pipeline/` and add its folder to
   `members` in the root `pyproject.toml`.
6. Fill in `rgc-engineering.yaml` and trim `.env.example` to the names the code reads.
7. Delete this section.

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
experiments/   one folder per experiment
tests/         tests that cross apps and packages
```

## Commands

| Command | What it does |
| --- | --- |
| `pnpm install` | Installs the TypeScript workspace |
| `pnpm py:sync` | Installs the Python workspace into `.venv/` |
| `pnpm dev` | Starts everything that runs locally |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | Lint, type check and unit tests for the TypeScript code |
| `pnpm lint:py`, `pnpm typecheck:py` | ruff and pyright over the Python code |
