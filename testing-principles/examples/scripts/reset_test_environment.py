"""Brings the test environment up to date from the repository. Run by the pipeline only.

    python scripts/reset_test_environment.py push     pull request: apply this branch's new
                                                      migrations, as a deploy would
    python scripts/reset_test_environment.py reset    nightly: drop everything, apply every
                                                      migration from empty, reload the seed

It names the test project in every command and refuses any other target.
The Supabase CLI flags below are those of version 2.119. Version 4 renames --linked to
--remote: check `supabase db reset --help` for the installed version.
"""

import io
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

TEST_PROJECT_REF = "replace-with-the-test-project-ref"
BUCKET = "test-data"
SEED = Path("tests/seed")


def supabase(*args: str) -> None:
    subprocess.run(["supabase", *args, "--project-ref", TEST_PROJECT_REF, "--yes"], check=True)


def load_seed(client, with_models: bool) -> None:
    from example_pipeline.rules import assign_split, split_key

    rows = json.loads((SEED / "products.json").read_text())

    # The mock file, problems included, goes to storage for the data tests.
    import duckdb

    with tempfile.TemporaryDirectory() as folder:
        parquet = Path(folder) / "products.parquet"
        duckdb.sql(
            f"copy (select * from read_json_auto('{SEED / 'products.json'}')) "
            f"to '{parquet}' (format parquet)"
        )
        upload(client, "seed/products.parquet", parquet.read_bytes())

    # The split of the mock products, for the leakage test.
    names = sorted({row["name"] for row in rows})
    split = [{"name": name, "side": assign_split(split_key(name))} for name in names]
    client.table("split_assignments").upsert(split, on_conflict="name").execute()

    if with_models:
        import torch

        from example_pipeline.model import TinyScorer

        torch.manual_seed(0)
        buffer = io.BytesIO()
        torch.save(TinyScorer().state_dict(), buffer)
        upload(client, "seed/mock-scorer.pt", buffer.getvalue())


def upload(client, path: str, content: bytes) -> None:
    client.storage.from_(BUCKET).upload(path, content, {"upsert": "true"})


def main() -> None:
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    if mode not in {"push", "reset"}:
        sys.exit("usage: reset_test_environment.py push|reset")
    url = os.environ["TEST_SUPABASE_URL"]
    if f"//{TEST_PROJECT_REF}." not in url:
        sys.exit(
            f"TEST_SUPABASE_URL is not the test project ({TEST_PROJECT_REF}). Nothing was changed."
        )

    if mode == "reset":
        supabase("db", "reset", "--linked", "--no-seed")
    else:
        supabase("db", "push", "--linked")

    from supabase import create_client

    sys.path.insert(0, "src")
    load_seed(
        create_client(url, os.environ["TEST_SUPABASE_SECRET_KEY"]), with_models=mode == "reset"
    )
    print(f"test environment {mode}: done")


if __name__ == "__main__":
    main()
