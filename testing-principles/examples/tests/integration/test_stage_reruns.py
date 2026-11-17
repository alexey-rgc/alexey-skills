"""Pull-request stage: one part, through its real entry point, against the test database.

The paid model is a fake that counts calls. The database is the hosted test project.
"""

import pytest

from example_pipeline.stage import run_scoring
from example_pipeline.store import SupabaseStore
from support.fakes import FakePaidModel


@pytest.fixture
def run_with_five_products(test_db, run_id):
    rows = [
        {"run_id": run_id, "product_id": f"p{i}", "name": f"Cola {i + 1} x 330ml"} for i in range(5)
    ]
    test_db.table("products").insert(rows).execute()
    yield run_id
    test_db.table("scores").delete().eq("run_id", run_id).execute()
    test_db.table("products").delete().eq("run_id", run_id).execute()


def scored_ids(test_db, run_id) -> list[str]:
    rows = test_db.table("scores").select("product_id").eq("run_id", run_id).execute().data
    return sorted(row["product_id"] for row in rows)


def test_a_rerun_leaves_one_score_per_product_and_pays_once_each(test_db, run_with_five_products):
    store, model = SupabaseStore(test_db), FakePaidModel()
    assert run_scoring(store, model, run_with_five_products) == 5
    assert run_scoring(store, model, run_with_five_products) == 0
    assert scored_ids(test_db, run_with_five_products) == ["p0", "p1", "p2", "p3", "p4"]
    assert model.calls == 5


def test_a_rerun_after_an_interruption_finishes_without_paying_twice(
    test_db, run_with_five_products
):
    store = SupabaseStore(test_db)
    interrupted = FakePaidModel(fail_on_call=3)
    with pytest.raises(ConnectionError):
        run_scoring(store, interrupted, run_with_five_products)
    resumed = FakePaidModel()
    run_scoring(store, resumed, run_with_five_products)
    assert scored_ids(test_db, run_with_five_products) == ["p0", "p1", "p2", "p3", "p4"]
    assert interrupted.calls + resumed.calls == 5
