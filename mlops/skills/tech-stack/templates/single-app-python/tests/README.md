# tests/

One folder per kind of test. A stage of the pipeline runs a folder, so moving a test to
another folder changes when it runs. A folder is created with its first test.

| Folder | Holds | Its stage runs |
| --- | --- | --- |
| `unit/` | Small tests: one process, no network, no disk | Every push, and on a laptop |
| `deployment/` | The migrations applied, the deployed change starting, access rules refusing | Every pull request |
| `integration/` | One part through its real entry point, against the pull request's database branch | Every pull request |
| `release/` | The one or two runs through the whole deployed system that must pass before a commit is released | Every merge to `main` |
| `data/` | The pipeline over the mock data, and the known cases | Nightly, and before a major change is merged |
| `ml/` | Model behaviour on the mock models, the split, training checks | Nightly, and before a major change is merged |
| `e2e/` | One thin run per main path through the deployed system | Nightly, and before a major change is merged |

Beside them, as they are needed: `fixtures/` (small hand-made inputs for unit tests),
`known-cases/` (cases with agreed answers), `seed/` (the mock data and mock models every
preview database is filled with) and `support/` (test doubles for paid services, helpers).

Everything after `unit/` runs in the pipeline only, against the preview environment. None of
it scores a model the project trained: its build does that, on staging. A test that
costs money carries the `paid` marker and runs only from the `nightly-paid` workflow, which
the owner starts by hand. `.github/workflows/` holds one file per stage.
