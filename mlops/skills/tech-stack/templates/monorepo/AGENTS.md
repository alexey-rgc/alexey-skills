# AGENTS.md: my-project

What this is: [README.md](README.md). The project's record: [rgc-engineering.yaml](rgc-engineering.yaml).

## Layout rules

- `apps/` holds what people use. `sidecars/` holds everything deployed outside Vercel.
  `packages/` holds shared code and has no entry points.
- One entry point per app and per sidecar. A second entry point is a second app.
- Every sidecar's `README.md` says where it deploys, how it starts, whether it runs locally and
  its health check.
- Python that runs is a sidecar in the uv workspace. Python that several programs import is a
  package.
- Schema changes are migration files in `supabase/migrations/`, merged through GitHub.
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

## Checks

- TypeScript: `pnpm lint`, `pnpm typecheck`.
- Python: `pnpm lint:py`, `pnpm typecheck:py`.
- `pnpm test` runs every part's unit tests, in both languages. A part's small tests sit in its
  own `tests/unit/`.
- The root `tests/` is laid out in [tests/README.md](tests/README.md). It runs in the pipeline
  only, against the preview environment.
