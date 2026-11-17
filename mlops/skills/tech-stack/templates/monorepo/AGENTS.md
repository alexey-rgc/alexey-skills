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

## Checks

- TypeScript: `pnpm lint`, `pnpm typecheck`, `pnpm test`.
- Python: `pnpm lint:py`, `pnpm typecheck:py`, `uv run --all-packages pytest`.
