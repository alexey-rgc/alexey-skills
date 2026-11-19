# my-app

One line on what this app does and who uses it.

## After copying this template

1. Rename `my-app` and the package folder `src/my_app/` (in `pyproject.toml`, `AGENTS.md`,
   the test and this file).
2. Run `uv sync` and commit the `uv.lock` it writes.
3. Fill in `rgc-engineering.yaml` and list in `.env.example` the names the code reads.
4. Keep `.github/workflows/push.yml`. Delete `pull-request.yml`, `release.yml`, `nightly.yml`
   and `nightly-paid.yml` until the project has its preview environment, then bring each back
   from the template with the first test of its stage. They call two scripts the project
   writes. `scripts/test_environment.py`: `branch` waits for a pull request's database branch
   and hands its URL and keys to the job, `rebuild` empties the `test` database, applies the
   migrations and loads `tests/seed/`, and `deploy` moves the `test` branch to a commit.
   `scripts/release.py`: `stage` deploys a commit without switching to it, `promote` switches
   it on, and `staging <ref>` deploys a commit to staging.
5. Delete this section.

## Commands

| Command | What it does |
| --- | --- |
| `uv sync` | Installs the app into `.venv/` |
| `uv run my-app` | Runs the app's one entry point |
| `uv run pytest` | Runs the unit tests, the one stage that runs on a laptop. The other stages are in [tests/README.md](tests/README.md) |
| `uv run pyright` | Type check |
| `uv run ruff check .` and `uv run ruff format --check .` | Lint and format checks |
