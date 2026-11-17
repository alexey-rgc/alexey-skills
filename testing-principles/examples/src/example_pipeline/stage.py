"""One pipeline stage: give every product of a run a score. Safe to run twice."""

from typing import Protocol

from example_pipeline.rules import normalise_pack_size


class Store(Protocol):
    def unscored_products(self, run_id: str) -> list[dict]: ...
    def save_score(self, run_id: str, product_id: str, score: float) -> None: ...


class Model(Protocol):
    def score(self, name: str) -> float: ...


def run_scoring(store: Store, model: Model, run_id: str) -> int:
    """Scores the products of this run that have no score yet. Returns how many it scored.

    Each score is saved as soon as it is paid for, so a rerun after an interruption pays only
    for what is still missing.
    """
    scored = 0
    for product in store.unscored_products(run_id):
        score = model.score(normalise_pack_size(product["name"]))
        store.save_score(run_id, product["product_id"], score)
        scored += 1
    return scored
