# tests/

One folder per kind of test. A stage of the pipeline runs a folder, so moving a test to
another folder changes when it runs. A folder is created with its first test.

| Folder | Holds | Its stage runs |
| --- | --- | --- |
| `unit/` | Small tests: one process, no network, no disk | Every push, and on a laptop |
| `deployment/` | The migrations applied, the deployed change starting, access rules refusing, and one run through the whole system | Every pull request |
| `integration/` | One part through its real entry point, against the pull request's database branch | Every pull request |
| `data/` | The pipeline over the mock data, and the known cases | The nightly test, on demand |
| `ml/` | Model behaviour on the mock models, the split, training checks | The nightly test, on demand |
| `e2e/` | One thin run per main path through the deployed system | The nightly test, on demand |

Beside them, as they are needed: `fixtures/` (small hand-made inputs for unit tests),
`known-cases/` (cases with agreed answers), `seed/` (the mock data and mock models every
preview database is filled with) and `support/` (fakes for paid services, helpers).

Everything after `unit/` runs in the pipeline only, against the preview environment. None of
it checks a model the project trained: its build does that, on staging. The nightly test has
no schedule: someone starts it on a pull request before merging a big change. A test that
costs money carries the `paid` marker and runs only from the `nightly-paid` workflow, which
the owner starts by hand. `.github/workflows/` holds one file per stage.
