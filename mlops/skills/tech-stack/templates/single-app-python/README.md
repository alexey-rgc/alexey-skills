# my-app

One line on what this app does and who uses it.

## After copying this template

1. Rename `my-app` and the package folder `src/my_app/` (in `pyproject.toml`, `AGENTS.md`,
   the test and this file).
2. Run `uv sync` and commit the `uv.lock` it writes.
3. Fill in `rgc-engineering.yaml` and list in `.env.example` the names the code reads.
4. Delete this section.

## Commands

| Command | What it does |
| --- | --- |
| `uv sync` | Installs the app into `.venv/` |
| `uv run my-app` | Runs the app's one entry point |
| `uv run pytest` | Runs the tests |
| `uv run pyright` | Type check |
| `uv run ruff check .` and `uv run ruff format --check .` | Lint and format checks |
