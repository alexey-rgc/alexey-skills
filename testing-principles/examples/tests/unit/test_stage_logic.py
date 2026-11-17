"""Unit stage: the stage's logic on a hand-made fixture, with an in-memory store."""

import json
from pathlib import Path

from example_pipeline.stage import run_scoring
from support.fakes import FakePaidModel, MemoryStore

FIXTURE = Path(__file__).parents[1] / "fixtures" / "products.json"


def products() -> list[dict]:
    return json.loads(FIXTURE.read_text())


def test_every_product_gets_one_score():
    store, model = MemoryStore(products()), FakePaidModel()
    assert run_scoring(store, model, "run-1") == 3
    assert sorted(product_id for _, product_id in store.scores) == ["p1", "p2", "p3"]


def test_a_second_run_scores_nothing_and_pays_nothing():
    store, model = MemoryStore(products()), FakePaidModel()
    run_scoring(store, model, "run-1")
    assert run_scoring(store, model, "run-1") == 0
    assert model.calls == 3


def test_an_empty_run_scores_nothing():
    assert run_scoring(MemoryStore([]), FakePaidModel(), "run-1") == 0
