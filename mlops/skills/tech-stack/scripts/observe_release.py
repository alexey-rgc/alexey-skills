"""Observe the deployed components in each configured environment and write a release record."""

import argparse
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def fetch(url):
    if not url.startswith("https://"):
        raise ValueError("release observers use HTTPS")
    request = Request(url, headers={"Accept": "application/json", "Cache-Control": "no-cache"})
    with urlopen(request, timeout=10) as response:
        return json.load(response)


def observe(config, sha, read=fetch):
    if not re.fullmatch("[a-f0-9]{40}", sha):
        raise ValueError("release requires a full commit SHA")
    targets = config["environments"]
    if "production" not in targets:
        raise ValueError("release must include production")
    records = {}
    for name, target in targets.items():
        expected = {k: sha if v == "@commit" else v for k, v in target["expected"].items()}
        if not expected or not all(isinstance(v, str) and v for v in expected.values()):
            raise ValueError("declare each deployed component and expected revision")
        entry = {"expected": expected, "observed": {}, "mismatches": []}
        records[name] = entry
        try:
            data = read(target["url"])
            actual = data["components"]
            if not isinstance(actual, dict):
                raise ValueError("invalid component revisions")
            entry["observed"] = {k: actual.get(k) for k in expected}
            entry["mismatches"] = [k for k, v in expected.items() if actual.get(k) != v]
            if data["environment"] != name:
                entry["mismatches"].append("environment")
            if target["models"]:
                # Compare the serving observation with production's independent registry read.
                models = data["models"]
                if not isinstance(models, list) or not models:
                    entry["mismatches"].append("model inventory")
                else:
                    scopes = set()
                    entry["models"] = []
                    for model in models:
                        scope, active, loaded = (model[k] for k in ("scope", "active", "loaded"))
                        if not all(
                            isinstance(v, str) and v.strip() for v in (scope, active, loaded)
                        ):
                            raise ValueError("invalid model identifiers")
                        if scope in scopes or active != loaded:
                            entry["mismatches"].append("model inventory")
                        scopes.add(scope)
                        entry["models"].append({"scope": scope, "active": active, "loaded": loaded})
        except (HTTPError, URLError, TimeoutError, KeyError, TypeError, ValueError) as error:
            entry["mismatches"].append("observer unavailable or malformed: " + type(error).__name__)
    return {
        "intended_commit": sha,
        "observed_at": datetime.now(timezone.utc).isoformat(),
        "environments": records,
        "verified": all(not r["mismatches"] for r in records.values()),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("--sha", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--timeout", type=int, default=300)
    args = parser.parse_args()
    config = json.loads(args.config.read_text())
    deadline = time.monotonic() + args.timeout
    while True:
        record = observe(config, args.sha)
        args.output.write_text(json.dumps(record, indent=2) + "\n")
        if record["verified"]:
            return 0
        if time.monotonic() >= deadline:
            print("Release did not converge. See the observed components in", args.output)
            return 1
        time.sleep(5)


if __name__ == "__main__":
    sys.exit(main())
