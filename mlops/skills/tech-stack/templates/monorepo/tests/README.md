# tests/

Everything that runs against the test project. Small tests do not live here: they sit beside
the part they test, in `<app, sidecar or package>/tests/unit/`, and run on every push.

One folder per kind of test. A stage of the pipeline runs a folder, so moving a test to
another folder changes when it runs. A folder is created with its first test.

| Folder | Holds | Its stage runs |
| --- | --- | --- |
| `deployment/` | The migrations applied, the deployed change starting, access rules refusing | Every pull request |
| `integration/` | One part through its real entry point, against the test project | Every pull request |
| `data/` | The pipeline over the mock data, and the known cases | Nightly |
| `ml/` | Model behaviour, the split, training checks | Nightly |
| `e2e/` | One thin run per main path through the deployed system | Nightly |

Beside them, as they are needed: `known-cases/` (cases with agreed answers), `seed/` (the mock
data and mock models the test project is filled with) and `support/` (fakes for paid
services, helpers).

Nothing here runs on a laptop: these stages run in the pipeline only. A test that costs money
carries the `paid` marker and runs only from the `nightly-paid` workflow, which the owner
starts by hand. `.github/workflows/` holds one file per stage.
