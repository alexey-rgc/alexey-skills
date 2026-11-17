# my-app

One line on what this app does and who uses it.

## After copying this template

This template holds only the files that go around a Next.js app. The app itself comes from
`create-next-app`.

1. Create the Next.js app at the repository root first: App Router, TypeScript, Tailwind 4.
2. Copy this template over it. It replaces the generated `.gitignore`, `AGENTS.md`, `CLAUDE.md`
   and this `README.md`.
3. In `package.json`: set `"packageManager"` to the pinned pnpm 11 release and `"engines"` to
   `{ "node": "24.x" }`, pin every dependency to one exact version, and replace the ESLint
   scripts and packages with Biome (`biome check .`, `biome format --write .`).
4. Run `pnpm install` and commit `pnpm-lock.yaml`.
5. Fill in `rgc-engineering.yaml` and trim `.env.example` to the names the code reads.
6. Delete this section.
