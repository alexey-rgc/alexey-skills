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
- Three environments: preview (each pull request and the `test` branch; mock data, no
  spending), staging (`staging`; builds and major changes, on real data) and production
  (`main`; runs what is proven and never trains).
- Design docs go in `docs/design/` and decision records in `docs/decisions/`, one file per
  decision.

## Checks

- TypeScript: `pnpm lint`, `pnpm typecheck`.
- Python: `pnpm lint:py`, `pnpm typecheck:py`.
- `pnpm test` runs every part's unit tests, in both languages. A part's small tests sit in its
  own `tests/unit/`.
- The root `tests/` is laid out in [tests/README.md](tests/README.md). It runs in the pipeline
  only, against the test project.
