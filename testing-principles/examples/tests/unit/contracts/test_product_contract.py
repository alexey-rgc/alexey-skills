"""Unit stage: this side of a contract, checked against the examples both sides share.

The TypeScript side runs its own validator over the same file. If either side changes the
contract alone, its test fails.
"""

import json
from pathlib import Path

import pytest

from example_pipeline.contracts import validate_product

EXAMPLES = json.loads((Path(__file__).parent / "product_examples.json").read_text())


@pytest.mark.parametrize("record", EXAMPLES["valid"])
def test_valid_examples_are_accepted(record):
    assert validate_product(record) == []


@pytest.mark.parametrize("case", EXAMPLES["invalid"], ids=lambda case: case["because"])
def test_invalid_examples_are_refused_for_the_stated_reason(case):
    assert validate_product(case["record"]) == [case["because"]]
