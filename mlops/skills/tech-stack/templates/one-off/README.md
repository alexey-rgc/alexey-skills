# one-off

One line on the single need this repository answers, and the date.

- `src/` holds the code. Run it with `uv run src/main.py`.
- `scripts/` holds the commands run by hand around it.
- Add a dependency with `uv add <name>`.
- Commit code, notes and explicitly cleared fixtures. Keep real snapshots and derived client outputs in ignored folders or private storage. Record the local deletion date before downloading.

When the work stops being a one-off (a second need, something that must keep running), move it
to a single-app repository or a monorepo.
