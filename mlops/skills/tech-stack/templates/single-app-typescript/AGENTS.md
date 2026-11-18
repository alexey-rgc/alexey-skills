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
  in the pipeline only, against the test project.
- Three environments: preview (each pull request and the `test` branch; mock data, no
  spending), staging (`staging`; builds and major changes, on real data) and production
  (`main`; runs what is proven and never trains).
- Design docs go in `docs/design/` and decision records in `docs/decisions/`, one file per
  decision.
