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
   scripts and packages with Biome (`biome check .`, `biome format --write .`). Add Vitest,
   and name three scripts as the pipeline calls them: `lint` (`biome check .`), `typecheck`
   (`tsc --noEmit`) and `test` (`vitest run tests/unit`).
4. Run `pnpm install` and commit `pnpm-lock.yaml`.
5. Fill in `rgc-engineering.yaml` and trim `.env.example` to the names the code reads.
6. Keep `.github/workflows/push.yml`. Delete `pull-request.yml`, `release.yml`, `nightly.yml`
   and `nightly-paid.yml` until the project has its preview environment (Supabase branching
   switched on for the repository, with a lasting branch for `test`), then bring each back
   from the template with the first test of its stage. Until `release.yml` is back, a merge
   goes live by the platforms' defaults, so bring it back before anything in production is
   worth protecting. They call scripts the project adds to
   `package.json` at that point: `test-environment:branch` (waits for a pull request's
   database branch and hands its URL and keys to the job), `test-environment:rebuild`,
   `test-environment:deploy`, `release:stage`, `release:switch`, `release:rollback`, `release:staging`,
   `test:deployment`, `test:integration`, `test:release`, `test:nightly` and `test:paid`.
7. Delete this section.

Tests are laid out in [tests/README.md](tests/README.md).
