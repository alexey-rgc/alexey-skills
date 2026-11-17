"""Reading the pipeline's settings. A missing one fails the test with a plain message."""

import os

import pytest


def require(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        pytest.fail(f"{name} is not set. This test runs in the pipeline only.", pytrace=False)
    return value
