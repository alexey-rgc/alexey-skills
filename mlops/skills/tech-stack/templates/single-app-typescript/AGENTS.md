# AGENTS.md: my-app

What this is: [README.md](README.md). The project's record: [rgc-engineering.yaml](rgc-engineering.yaml).

- One Next.js app at the repository root, with shared code in `lib/`.
- When a second program is needed, on another server or for another purpose, the repository
  becomes a monorepo of `apps/`, `sidecars/` and `packages/`.
- Rows are read and written through the Supabase clients in `lib/db`, as the signed-in user.
  Anything that needs a secret goes through a Server Action.
- Lint and format are Biome's (`biome.json`), not ESLint and Prettier.
- Screens are built from RGC UI (`@rgc-labs/ui`). A plain shadcn component only in an extra
  case, with the owner's approval.
- Tests are laid out in [tests/README.md](tests/README.md). Everything after `tests/unit/` runs
  in the pipeline only, against the preview environment.
- Only `main` feeds releases. Follow the workspace rules for experiments, features and small
  changes. PR previews use synthetic data and budgeted CI infrastructure. For ML builds use
  separate staging (training and evaluation) and production (serving).
- A change on `main` authorizes deployment. Record the deployed revisions after rollout.
  A model becomes live for its scope when its trusted build passes the evaluation policy.
- `experiments/` runs under lighter rules. Each experiment has its own `pyproject.toml` and a
  README holding its charter.
- Design docs go in `docs/design/` and decision records in `docs/decisions/`, one file per
  decision.
