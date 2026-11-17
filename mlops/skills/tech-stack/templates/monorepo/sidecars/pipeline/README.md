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
- **Python version**: deployed, the code here runs on the task image's Python, which is 3.11, so
  it is written for 3.11 (`requires-python = ">=3.11"`, ruff target `py311`). Locally it runs on
  the workspace's Python, so ruff is what catches syntax 3.11 cannot run. A sidecar copied from
  this one that is not a task step goes back to `requires-python = ">3.12.6"` and drops the
  `[tool.ruff]` block.
