"""Small pure rules. Everything here can be tested in one process, with no network or disk."""

import hashlib
import re

_PACK = re.compile(r"(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(ml|l|g|kg)\b")
_SIZE = re.compile(r"\b(?:\d+x)?\d+(?:\.\d+)?\s*(?:ml|l|g|kg)\b")


def normalise_pack_size(name: str) -> str:
    """'Cola 6 x 330ml' and 'Cola 6x330 ML' both become 'cola 6x330ml'."""
    text = " ".join(name.lower().split())
    return _PACK.sub(lambda m: f"{m.group(1)}x{m.group(2)}{m.group(3)}", text)


def split_key(name: str) -> str:
    """The name with every size removed, so size variants of one product share a key."""
    return " ".join(_SIZE.sub("", normalise_pack_size(name)).split())


def assign_split(key: str, test_share: float = 0.2) -> str:
    """'train' or 'test', decided by a hash of the key, so it never changes between runs."""
    bucket = int(hashlib.sha256(key.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
    return "test" if bucket < test_share else "train"
