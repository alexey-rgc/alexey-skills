"""Shared by every test: the paid switch, the test environment's clients and the run id."""

import os
import uuid

import pytest

from support.env import require

# The test project's reference. It is not a secret. No test runs against any other project.
TEST_PROJECT_REF = "replace-with-the-test-project-ref"
BUCKET = "test-data"


def pytest_addoption(parser):
    parser.addoption(
        "--paid",
        action="store_true",
        default=False,
        help="Run the tests that cost money. Only for a run the owner approved.",
    )


def pytest_collection_modifyitems(config, items):
    """Without --paid, paid tests are skipped and the report says so."""
    if config.getoption("--paid"):
        return
    skip = pytest.mark.skip(reason="paid test: not approved for this run")
    for item in items:
        if "paid" in item.keywords:
            item.add_marker(skip)


@pytest.fixture(scope="session")
def test_db():
    """A client for the test project, with the secret key. Refuses any other target."""
    from supabase import create_client

    url = require("TEST_SUPABASE_URL")
    if f"//{TEST_PROJECT_REF}." not in url:
        pytest.fail(
            f"TEST_SUPABASE_URL is not the test project ({TEST_PROJECT_REF}).", pytrace=False
        )
    return create_client(url, require("TEST_SUPABASE_SECRET_KEY"))


@pytest.fixture(scope="session")
def test_storage(test_db):
    """The test project's bucket of mock data and mock models."""
    return test_db.storage.from_(BUCKET)


@pytest.fixture
def run_id():
    """Each test writes under its own run id and reads only that."""
    return f"{os.environ.get('TEST_RUN_ID', 'manual')}-{uuid.uuid4().hex[:8]}"
