# MLOps

Use these Claude skills to design and operate projects with data pipelines or trained models. The architecture, frontend, functional coding and testing skills cover how to change a system. The tech stack includes project templates, PR preview resolution, release observation, workload access policies and model bundle verification. The model evaluation skill qualifies methods and evaluates candidate builds.

- [Model qualification and executable example](skills/model-evaluation/SKILL.md)
- [Release workflow and provider setup](skills/tech-stack/references/release-workflow.md)
- [Batch operations and delivery recovery](skills/architecture-design/references/batch-operations.md)
- [Plugin acceptance tests](tests/test_plugin.py)

Run `uv run --python 3.11 --with jsonschema==4.25.1 python -m unittest discover -s tests` from this directory. For the PostgreSQL permissions and activation checks, run `bash tests/test_sql.sh` with `PG_BIN` set to the directory containing PostgreSQL 17 binaries.

With Node and pnpm at the monorepo template versions, run `python3 tests/check_templates.py` to exercise all four starter layouts and the Chromium smoke test from temporary copies.
