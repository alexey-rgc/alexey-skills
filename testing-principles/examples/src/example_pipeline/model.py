"""A tiny scorer with the same interface as the real model. The mock model is one of these."""

import zlib

import torch
from torch import nn

from example_pipeline.rules import normalise_pack_size

SIZE = 64


def featurise(name: str) -> torch.Tensor:
    """Counts of hashed character trigrams of the normalised name. The same on every machine."""
    text = normalise_pack_size(name)
    vector = torch.zeros(SIZE)
    for i in range(len(text) - 2):
        vector[zlib.crc32(text[i : i + 3].encode()) % SIZE] += 1.0
    return vector


class TinyScorer(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.net = nn.Sequential(nn.Linear(SIZE, 16), nn.ReLU(), nn.Linear(16, 1))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return torch.sigmoid(self.net(x)).squeeze(-1)
