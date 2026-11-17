# Examples: one test per stage, and the pipeline

A small working layout to copy from. It shows the shape; the code under test is a toy.
The tools are the ones `tech-stack` names for Python (uv, ruff, pytest, Supabase, DuckDB,
PyTorch, Trigger.dev, OpenRouter). A TypeScript project keeps the same folders and stages.

## What is here

| Path | What it shows | Stage |
| --- | --- | --- |
| `tests/unit/test_rules.py` | Pure rules; expected values written by hand; a property where no exact answer exists | Push |
| `tests/unit/test_stage_logic.py` | Stage logic on a hand-made fixture with an in-memory store | Push |
| `tests/unit/contracts/` | One side of a contract against examples both sides share | Push |
| `tests/deployment/test_database.py` | The pull request's migrations reached the test database; a visitor is refused | Pull request |
| `tests/deployment/test_preview.py` | The deployed preview answers its health check at this commit | Pull request |
| `tests/integration/test_stage_reruns.py` | A stage against the test database: run twice, and rerun after an interruption, with a fake counting paid calls | Pull request |
| `tests/data/test_entry_check.py` | The pipeline's entry check finds exactly the problems planted in the mock data | Nightly |
| `tests/ml/test_training_checks.py` | Cheap training checks on a tiny sample | Nightly |
| `tests/ml/test_split.py` | No product on both sides of the split | Nightly |
| `tests/ml/test_model_behaviour.py` | Behaviour tests on the mock model; the real model's quality as a paid test that reports a number | Nightly, and paid |
| `tests/e2e/test_pipeline_run.py` | One thin run: start the deployed task, wait, read the stored result | Nightly |
| `tests/conftest.py` | The paid switch, the test environment's clients (they refuse any other project), the run id | |
| `tests/support/` | The fake paid model and the in-memory store | |
| `tests/seed/`, `tests/known-cases/`, `tests/fixtures/` | Mock data with planted problems, agreed answers, unit fixtures | |
| `scripts/reset_test_environment.py` | Applies migrations to the test project and loads the mock data and mock model | |
| `workflows/` | The four pipeline files. Copy them to `.github/workflows/` | |
| `supabase/migrations/` | The three tables the examples use | |

## Setting it up in a project

1. Create the test environment: one hosted Supabase project used for nothing else, with a
   storage bucket named `test-data`.
2. Put its reference in `TEST_PROJECT_REF`, in `tests/conftest.py` and in
   `scripts/reset_test_environment.py`. Both refuse to run against any other project.
3. Copy `workflows/` to `.github/workflows/`.
4. Add the settings to the GitHub repository:

| Name | Kind | Used by |
| --- | --- | --- |
| `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY` | variable | pull request, nightly, paid |
| `TEST_SUPABASE_SECRET_KEY`, `TEST_SUPABASE_ACCESS_TOKEN`, `TEST_SUPABASE_DB_PASSWORD` | secret | pull request, nightly |
| `TEST_TRIGGER_SECRET_KEY` (the job runner's test environment) | secret | nightly |
| `PAID_OPENROUTER_API_KEY`, `TEST_PAID_MODEL` | secret, variable | paid only |

5. Pin every action and every dependency to one exact version.

## The commands

```bash
uv run pytest tests/unit
```

```bash
uv run pytest tests/deployment tests/integration
```

```bash
uv run pytest tests/data tests/ml tests/e2e -rs
```

```bash
uv run pytest tests/data tests/ml tests/e2e -m paid --paid
```

Only the first runs on a laptop. The others need the test environment's settings, which only
the pipeline holds.

## What has and has not been run

- **Run and passing here**: `tests/unit/` and `tests/ml/test_training_checks.py`, and the
  entry check's queries against a local copy of the mock file.
- **Not run**: everything that needs the hosted test project, the deployed preview or the job
  runner (`tests/integration/`, `tests/deployment/`, `tests/data/`, `tests/ml/test_split.py`,
  `tests/ml/test_model_behaviour.py`, `tests/e2e/`), the script, and the four workflow files,
  which have never run on GitHub. Treat them as a first draft to prove in a real project. The
  paid test has not been run and must not be without the owner's approval.

## Things to know

- The Supabase CLI flags in the script are those of version 2.119. Later versions rename them.
- GitHub keeps one waiting run per concurrency group. With several pull requests open at
  once, an older waiting run is replaced by a newer one and has to be started again.
- The preview job relies on the hosting platform reporting a deployment to GitHub with the
  preview's address, as Vercel does.
