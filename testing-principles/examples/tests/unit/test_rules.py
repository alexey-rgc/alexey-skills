"""Unit stage: every push. One process, no network, no disk."""

from example_pipeline.rules import assign_split, normalise_pack_size, split_key


def test_pack_size_spellings_become_one_form():
    # The expected text was written by hand, not copied from the function's output.
    assert normalise_pack_size("Cola 6 x 330ml") == "cola 6x330ml"
    assert normalise_pack_size("Cola 6x330 ML") == "cola 6x330ml"


def test_size_variants_of_one_product_share_a_split_key():
    assert split_key("Cola 6 x 330ml") == "cola"
    assert split_key("Cola 2L") == "cola"


def test_a_key_always_lands_on_the_same_side():
    # No exact answer exists for which side, so assert the property: it never changes.
    assert len({assign_split("cola") for _ in range(50)}) == 1


def test_about_a_fifth_of_keys_go_to_the_test_side():
    sides = [assign_split(f"product {i}") for i in range(2000)]
    assert 0.15 < sides.count("test") / len(sides) < 0.25
