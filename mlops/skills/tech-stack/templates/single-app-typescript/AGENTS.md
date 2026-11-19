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
- Three environments, and a branch is not one of them: preview (each pull request and the
  `test` branch; mock data, no spending), staging (follows `main`; builds, experiments and
  trials of major changes, on snapshots of real data) and production (the released commit of
  `main`; runs what is proven and never trains).
- A merge to `main` does not go live by itself: the release workflow runs the release check
  and then switches the version on. A model reaches production by being published.
- `experiments/` runs under lighter rules. Each experiment has its own `pyproject.toml` and a
  README holding its charter.
- Design docs go in `docs/design/` and decision records in `docs/decisions/`, one file per
  decision.
