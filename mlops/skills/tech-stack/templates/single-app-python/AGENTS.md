# AGENTS.md: my-app

What this is: [README.md](README.md). The project's record: [rgc-engineering.yaml](rgc-engineering.yaml).

- One app with one entry point: `src/my_app/__main__.py`.
- When a second program is needed, on another server or for another purpose, the repository
  becomes a monorepo of `apps/`, `sidecars/` and `packages/`. Do not add a second entry point here.
- Checks: `uv run ruff check .`, `uv run ruff format --check .`, `uv run pyright`, `uv run pytest`
  (the unit stage).
- Tests are laid out in [tests/README.md](tests/README.md). Everything after `tests/unit/` runs
  in the pipeline only, against the test project.
- Three environments: preview (each pull request and the `test` branch; mock data, no
  spending), staging (`staging`; builds and major changes, on real data) and production
  (`main`; runs what is proven and never trains).
- Design docs go in `docs/design/` and decision records in `docs/decisions/`, one file per
  decision.
