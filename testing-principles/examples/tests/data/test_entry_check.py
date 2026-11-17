"""Nightly stage: the pipeline's entry check, run over the mock data in the test environment.

The mock file has problems planted in it by hand. The expected counts below come from
tests/known-cases/planted_problems.json, which a person wrote, not from the check's output.
"""

import json
from pathlib import Path

import pytest

from example_pipeline.checks import find_problems

PLANTED = json.loads(
    (Path(__file__).parents[1] / "known-cases" / "planted_problems.json").read_text()
)


@pytest.fixture(scope="module")
def mock_products(test_storage, tmp_path_factory) -> str:
    path = tmp_path_factory.mktemp("data") / "products.parquet"
    path.write_bytes(test_storage.download("seed/products.parquet"))
    return str(path)


def test_the_entry_check_finds_exactly_the_planted_problems(mock_products):
    assert find_problems(mock_products) == PLANTED
