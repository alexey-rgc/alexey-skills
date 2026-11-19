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
- Three environments: preview (each pull request's own copy; fake data, no spending), staging
  (a copy of real data; models are trained and experiments run there) and production (live;
  never trains). Staging and production both run `main`, the only lasting branch.
- A merge to `main` goes live, so it needs the pull-request checks to pass on an up-to-date
  branch. A model goes live when its build's checks are green.
- `experiments/` runs under lighter rules. Each experiment has its own `pyproject.toml` and a
  README holding its charter.
- Design docs go in `docs/design/` and decision records in `docs/decisions/`, one file per
  decision.
