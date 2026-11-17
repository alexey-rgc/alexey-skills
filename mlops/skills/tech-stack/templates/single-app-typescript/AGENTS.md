# AGENTS.md: my-app

What this is: [README.md](README.md). The project's record: [rgc-engineering.yaml](rgc-engineering.yaml).

- One Next.js app at the repository root, with shared code in `lib/`.
- When a second program is needed, on another server or for another purpose, the repository
  becomes a monorepo of `apps/`, `sidecars/` and `packages/`.
- Rows are read and written through the Supabase clients in `lib/db`, as the signed-in user.
  Anything that needs a secret goes through a Server Action.
- Lint and format are Biome's (`biome.json`), not ESLint and Prettier.
