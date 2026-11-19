# tests/

One folder per kind of test. A stage of the pipeline runs a folder, so moving a test to
another folder changes when it runs. A folder is created with its first test.

| Folder | Holds | Its stage runs |
| --- | --- | --- |
| `unit/` | Small tests: one process, no network, no disk | Every push, and on a laptop |
| `deployment/` | The migrations applied, the deployed change starting, access rules refusing, and the one journey that must work | Every pull request |
| `integration/` | One part through its real entry point, against the pull request's database branch | Every pull request |
| `e2e/` | The main journeys in a browser, against the pull request's preview | The nightly test, on demand |

Beside them, as they are needed: `fixtures/` (small hand-made inputs for unit tests), `seed/`
(the mock data every preview database is filled with) and `support/` (fakes for paid services,
helpers).

Everything after `unit/` runs in the pipeline only, against the preview environment. A test that
costs money is named `*.paid.test.ts` and runs only from the `nightly-paid` workflow, which
the owner starts by hand. `.github/workflows/` holds one file per stage.
