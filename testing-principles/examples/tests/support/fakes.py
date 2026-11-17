"""Stand-ins for things that cost money or are slow. No test logic lives here."""


class FakePaidModel:
    """Stands in for the paid model and counts the calls that would have cost money."""

    def __init__(self, fail_on_call: int | None = None) -> None:
        self.calls = 0
        self.fail_on_call = fail_on_call

    def score(self, name: str) -> float:
        if self.calls + 1 == self.fail_on_call:
            raise ConnectionError("interrupted on purpose")
        self.calls += 1
        return round(len(name) / 100, 4)


class MemoryStore:
    """The stage's store, in memory, for unit tests."""

    def __init__(self, products: list[dict]) -> None:
        self.products = products
        self.scores: dict[tuple[str, str], float] = {}

    def unscored_products(self, run_id: str) -> list[dict]:
        return [p for p in self.products if (run_id, p["product_id"]) not in self.scores]

    def save_score(self, run_id: str, product_id: str, score: float) -> None:
        self.scores[(run_id, product_id)] = score
