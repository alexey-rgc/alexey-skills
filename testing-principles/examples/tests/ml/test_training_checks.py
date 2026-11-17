"""Nightly stage, free: cheap checks on the training code, on a tiny sample, on a CPU.

Run these by hand before any paid training run too. They take seconds and catch the training
bugs that raise no error.
"""

import math

import torch
from torch import nn

from example_pipeline.model import TinyScorer, featurise

NAMES = [
    "Cola 6 x 330ml",
    "Lemonade 6 x 330ml",
    "Oat Drink 1L",
    "Sparkling Water 500ml",
    "Orange Juice 1L",
    "Apple Juice 1L",
    "Tonic Water 4 x 150ml",
    "Ginger Beer 330ml",
]
LABELS = torch.tensor([1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0])


def batch() -> torch.Tensor:
    return torch.stack([featurise(name) for name in NAMES])


def test_one_score_per_input_between_zero_and_one():
    scores = TinyScorer()(batch())
    assert scores.shape == (8,)
    assert bool(((scores > 0) & (scores < 1)).all())


def test_the_starting_loss_is_near_chance():
    # With two balanced classes an untrained model should sit near ln 2. Far from it means the
    # labels, the loss or the output layer are wired wrongly.
    torch.manual_seed(0)
    loss = nn.functional.binary_cross_entropy(TinyScorer()(batch()), LABELS).item()
    assert abs(loss - math.log(2)) < 0.2


def test_the_model_can_memorise_eight_examples():
    torch.manual_seed(0)
    model = TinyScorer()
    optimiser = torch.optim.Adam(model.parameters(), lr=0.01)
    for _ in range(300):
        optimiser.zero_grad()
        loss = nn.functional.binary_cross_entropy(model(batch()), LABELS)
        loss.backward()
        optimiser.step()
    assert loss.item() < 0.05
