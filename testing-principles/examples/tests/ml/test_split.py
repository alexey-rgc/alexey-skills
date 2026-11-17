"""Nightly stage, free: no product, and no size variant of one, sits on both sides of the split."""

from example_pipeline.rules import split_key


def test_no_product_is_on_both_sides_of_the_split(test_db):
    rows = test_db.table("split_assignments").select("name,side").execute().data
    assert rows, "the split is empty, so this test would prove nothing"
    train = {split_key(row["name"]) for row in rows if row["side"] == "train"}
    test = {split_key(row["name"]) for row in rows if row["side"] == "test"}
    assert train & test == set()
