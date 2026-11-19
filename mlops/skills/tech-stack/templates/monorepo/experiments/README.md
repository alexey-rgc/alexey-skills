# experiments/

One folder per experiment, on its own branch. An experiment answers a question and runs under
lighter rules than the system: no design doc, no required tests, no lint limits and no type
check. It keeps its own `pyproject.toml` and lockfile, outside the workspace, and may add a
library the stack does not name (tell the owner in one line when adding it).

What still holds: real data only as a snapshot, with read access to the assigned snapshot and writes limited to this run’s result prefix; spending
through the system's one path, under a cap the owner approved; nothing in the system imports
from here; nothing made here is published or delivered.

## The charter

Each experiment's `README.md` holds these lines, filled in before the first run:

| Line | What it says |
| --- | --- |
| Question | What is being found out, and what would be done differently for each answer |
| Baseline | What the result is compared with, run on the same data |
| Data | The snapshot identifier |
| Metric | What is measured, stated before the runs |
| Seeds | Fixed and recorded; where results vary, how many runs and the spread |
| Split | The rule, and the check that no test item or near-copy sits in training |
| Test data | Used for the final number only; nothing is chosen on it |

After the runs it gains two more: the result beside the baseline, and the decision (promote,
drop, or run again). Record the deletion date for local copies. Bulky outputs go in `<experiment>/results/`, which is not committed.

Promotion into the system is the owner's decision and means rewriting the useful part into an
app, a sidecar or a package, with a contract and tests. Moving the folder is not promotion.
