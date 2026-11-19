# my-app

One line on what this app does and who uses it.

## After copying this template

1. Rename `my-app` and the package folder `src/my_app/` (in `pyproject.toml`, `AGENTS.md`,
   the test and this file).
2. Run `uv sync` and commit the `uv.lock` it writes.
3. Fill in `rgc-engineering.yaml` and list in `.env.example` the names the code reads.
4. Keep `.github/workflows/push.yml`. Delete `pull-request.yml`, `nightly.yml` and
   `nightly-paid.yml` until the project has its preview environment (Supabase branching
   switched on for the repository), then bring each back from the template with the first
   test of its stage. They call `scripts/test_environment.py branch`, which the project
   writes: it waits for a pull request's database branch and hands its URL and keys to the
   job. Then set GitHub to require the pull-request checks and an up-to-date branch before a
   merge.
5. Delete this section.

## Commands

| Command | What it does |
| --- | --- |
| `uv sync` | Installs the app into `.venv/` |
| `uv run my-app` | Runs the app's one entry point |
| `uv run pytest` | Runs the unit tests, the one stage that runs on a laptop. The other stages are in [tests/README.md](tests/README.md) |
| `uv run pyright` | Type check |
| `uv run ruff check .` and `uv run ruff format --check .` | Lint and format checks |
