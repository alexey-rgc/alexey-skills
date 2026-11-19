# my-app

One line on what this app does and who uses it.

## After copying this template

1. Rename `my-app` and the package folder `src/my_app/` (in `pyproject.toml`, `AGENTS.md`,
   the test and this file).
2. Run `uv sync` and commit the `uv.lock` it writes.
3. Fill in `rgc-engineering.yaml` and list in `.env.example` the names the code reads.
4. Keep `.github/workflows/push.yml`. Delete `pull-request.yml`, `release.yml`, `nightly.yml`,
   `nightly-paid.yml` and `handover.yml` until the project has its preview environment
   (Supabase branching switched on for the repository, with a lasting branch for `test`), then
   bring each back from the template with the first test of its stage. Until `release.yml` is
   back, a merge goes live by the platforms' defaults, so bring it back before anything in
   production is worth protecting. They call three scripts the project writes. `scripts/test_environment.py`: `branch` waits for a pull request's database branch
   and hands its URL and keys to the job, `rebuild` empties the `test` database, applies the
   migrations and loads `tests/seed/`, and `deploy` moves the `test` branch to a commit.
   `scripts/release.py`: `stage` deploys a commit without switching to it, `switch` switches
   it on, `rollback` switches back to the version before, and `staging <ref>` deploys a
   commit to staging. `scripts/handover.py`: `build` has production put out a snapshot and
   starts a scope's build on staging, `publish` has production import an approved bundle, and
   `withdraw` switches a scope back. Delete `handover.yml` if the app trains no model.
5. Delete this section.

## Commands

| Command | What it does |
| --- | --- |
| `uv sync` | Installs the app into `.venv/` |
| `uv run my-app` | Runs the app's one entry point |
| `uv run pytest` | Runs the unit tests, the one stage that runs on a laptop. The other stages are in [tests/README.md](tests/README.md) |
| `uv run pyright` | Type check |
| `uv run ruff check .` and `uv run ruff format --check .` | Lint and format checks |
