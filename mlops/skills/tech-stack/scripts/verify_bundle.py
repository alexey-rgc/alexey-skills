# /// script
# requires-python = ">=3.11"
# dependencies = ["jsonschema==4.25.1"]
# ///
"""Verify a downloaded bundle before production registers it as eligible."""

import argparse
import hashlib
import json
import os
from pathlib import Path
from urllib.request import Request, urlopen

from jsonschema import Draft202012Validator


def verify(folder, schema):
    root = folder.resolve()
    raw = (root / "manifest.json").read_bytes()
    bundle = json.loads(raw)
    Draft202012Validator(schema).validate(bundle)
    paths = {}
    for kind, artifact in bundle["files"].items():
        path = (root / artifact["path"]).resolve()
        if not path.is_relative_to(root) or path in paths.values() or not path.is_file():
            raise ValueError(f"invalid {kind} path")
        with path.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != artifact["sha256"]:
                raise ValueError(f"{kind} digest mismatch")
        paths[kind] = path
    report = json.loads(paths["evaluation"].read_bytes())
    if report.get("decision") != "promote" or report.get("candidate") != bundle["bundle_id"]:
        raise ValueError("evaluation did not approve this bundle")
    for field in ("method", "scope", "snapshot"):
        if report.get(field) != bundle[field]:
            raise ValueError(f"evaluation {field} mismatch")
    return bundle, hashlib.sha256(raw).hexdigest()


def activate(payload):
    """Submit an already verified manifest to the enrolled production worker's RPC."""
    url = os.environ["PRODUCTION_SUPABASE_URL"].rstrip("/")
    if not url.startswith("https://"):
        raise ValueError("production RPC requires HTTPS")
    request = Request(
        url + "/rest/v1/rpc/activate_verified_bundle",
        data=json.dumps(payload).encode(),
        headers={
            "Content-Type": "application/json",
            "apikey": os.environ["PRODUCTION_PUBLISHABLE_KEY"],
            "Authorization": "Bearer " + os.environ["PRODUCTION_IMPORTER_ACCESS_TOKEN"],
        },
        method="POST",
    )
    with urlopen(request, timeout=20) as response:
        response.read()


def import_candidate(folder, schema, submit=None):
    bundle, digest = verify(folder, schema)
    if submit is not None:
        submit(
            {
                "p_scope": bundle["scope"],
                "p_bundle": bundle["bundle_id"],
                "p_manifest_sha256": digest,
            }
        )
    return bundle["bundle_id"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument(
        "--schema",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "assets/bundle.schema.json",
    )
    parser.add_argument(
        "--activate", action="store_true", help="activate using the production importer identity"
    )
    args = parser.parse_args()
    print(
        import_candidate(
            args.folder, json.loads(args.schema.read_text()), activate if args.activate else None
        )
    )
