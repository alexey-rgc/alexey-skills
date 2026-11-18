"""Shared by every test: the paid switch."""

import pytest


def pytest_addoption(parser: pytest.Parser) -> None:
    parser.addoption(
        "--paid",
        action="store_true",
        default=False,
        help="Run the tests that cost money. Only for a run the owner started.",
    )


def pytest_collection_modifyitems(config: pytest.Config, items: list[pytest.Item]) -> None:
    """Without --paid, a paid test is skipped and the report says so."""
    if config.getoption("--paid"):
        return
    skip = pytest.mark.skip(reason="paid test: the owner has not started a paid run")
    for item in items:
        if "paid" in item.keywords:
            item.add_marker(skip)
