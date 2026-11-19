# sidecars/pipeline

The Python stage code that the Trigger.dev tasks run as steps. This folder is also the pattern
for every other Python sidecar: copy it, rename the package, and add the new folder to `members`
in the root `pyproject.toml`.

| | |
| --- | --- |
| **Where it deploys** | With the tasks, in the same image |
| **How it starts** | `uv run pipeline <stage>`, called by a task |
| **Whether it runs locally** | Yes |
| **Health check** | `uv run pipeline` with no stage prints its usage and exits with 2 |

- **Entry point**: `src/pipeline/__main__.py`, and only that.
- **Python version**: 3.11, as in every member of the workspace (`requires-python = "==3.11.*"`).
  It is the version the task image runs, so a laptop, the pipeline and the deployed step all
  run the same one.
- **Dependencies when deployed**: `uv export --frozen --no-dev --package pipeline` writes the
  requirements file that Trigger.dev's Python extension installs, so the task image holds
  what the lockfile says.
