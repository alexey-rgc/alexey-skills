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
6. Keep `.github/workflows/push.yml`. Delete `pull-request.yml`, `nightly.yml` and
   `nightly-paid.yml` until the project has its configured preview services, then bring each back from the template with the first
   test of its stage. The included preview resolver uses the workflow's PR and head SHA.
   Set GitHub variable `TEST_PREVIEW_COMPONENTS` to the comma-separated services deployed here
   (`database`, `web`, `tasks`). Set the matching provider variables and tokens listed in
   the workflow, using a dedicated synthetic-data preview parent. See the plugin's
   `tech-stack/references/release-workflow.md` for setup and acceptance checks.
   Require the PR checks on an up-to-date branch when the project's merge policy uses PRs.
   For a web app, install `@playwright/test` as an exact root dev dependency, set
   `TEST_SMOKE_PATH` and `TEST_SMOKE_HEADING`, and adapt the browser journey to the app.
   Add project commands `test:deployment`, `test:integration`, `test:nightly` and `test:paid` with their first tests.
7. Delete this section.

Tests are laid out in [tests/README.md](tests/README.md).
