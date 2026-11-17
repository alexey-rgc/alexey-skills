"""Nightly stage: behaviour tests on the mock model (free), and the real model's quality (paid).

The mock model proves the code around the model. Only the paid test says anything about the
real model, and it reports a number for the owner without judging it.
"""

import json
import os
from pathlib import Path

import pytest
import torch

from example_pipeline.model import TinyScorer, featurise
from support.env import require

KNOWN_PAIRS = Path(__file__).parents[1] / "known-cases" / "pairs.json"


@pytest.fixture(scope="module")
def mock_model(test_storage, tmp_path_factory) -> TinyScorer:
    path = tmp_path_factory.mktemp("models") / "mock-scorer.pt"
    path.write_bytes(test_storage.download("seed/mock-scorer.pt"))
    model = TinyScorer()
    model.load_state_dict(torch.load(path, weights_only=True))
    return model.eval()


def test_respelling_the_pack_size_does_not_change_the_score(mock_model):
    first = mock_model(featurise("Cola 6 x 330ml")).item()
    second = mock_model(featurise("Cola 6x330 ML")).item()
    assert first == pytest.approx(second)


def test_the_same_input_scores_the_same_twice(mock_model):
    name = featurise("Oat Drink 1L")
    assert mock_model(name).item() == mock_model(name).item()


@pytest.mark.paid
def test_the_real_model_on_the_known_pairs(record_property):
    """Paid: calls the real model. Needs the owner's approval for the run."""
    from example_pipeline.paid_model import PaidModel

    cap = int(os.environ.get("TEST_PAID_MAX_CASES", "20"))  # the most this test may send
    pairs = json.loads(KNOWN_PAIRS.read_text())[:cap]
    model = PaidModel(require("OPENROUTER_API_KEY"), require("TEST_PAID_MODEL"))
    right = sum(model.same_product(p["a"], p["b"]) == p["same"] for p in pairs)
    # Quality is reported, not judged: the number goes into the run's report for the owner.
    record_property("known_pair_accuracy", right / len(pairs))
    record_property("known_pairs_sent", len(pairs))
    assert pairs, "no known pairs were sent"
