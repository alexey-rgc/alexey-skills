"""Evaluate classification predictions against a frozen, independently supplied build manifest."""

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path
from statistics import NormalDist


def require(condition, message):
    if not condition:
        raise ValueError(message)


def name(value, field):
    require(isinstance(value, str) and value.strip(), f"missing {field}")
    return value


def number(value, low, high, field):
    require(
        type(value) in (int, float) and math.isfinite(value) and low <= value <= high,
        f"invalid {field}",
    )
    return value


def interval(hits, total, confidence=0.95):
    """Wilson interval for a binomial proportion."""
    z = NormalDist().inv_cdf((1 + confidence) / 2)
    p = hits / total
    center = p + z * z / (2 * total)
    margin = z * math.sqrt(p * (1 - p) / total + z * z / (4 * total * total))
    scale = 1 + z * z / total
    return [max(0, (center - margin) / scale), min(1, (center + margin) / scale)]


def check_splits(rows):
    seen_ids, partitions, eval_groups = set(), {}, set()
    for row in rows:
        key = name(row["id"], "case id")
        group = name(row["group"], "leakage group")
        split = row["split"]
        require(split in ("train", "validation", "test"), "invalid split")
        require(key not in seen_ids, "duplicate case id")
        require(partitions.setdefault(group, split) == split, "cross-split leakage")
        seen_ids.add(key)
        if split == "test" and row["kind"] == "proxy":
            require(group not in eval_groups, "use one proxy observation per sampling group")
            eval_groups.add(group)
    require("train" in partitions.values(), "missing training inventory")
    require(eval_groups, "missing held-out proxy groups")


def score_slice(rows, limits, incumbent):
    minimum = limits["min_scored"]
    require(type(minimum) is int and minimum > 0, "invalid min_scored")
    coverage_floor = number(limits["min_coverage"], 0, 1, "min_coverage")
    score_floor = number(limits["min_score"], 0, 1, "min_score")
    delta_floor = number(limits["min_delta"], -1, 1, "min_delta")
    agreed = [(truth, pred) for truth, pred in rows if truth["judges"][0] == truth["judges"][1]]
    n = len(agreed)
    coverage = n / len(rows) if rows else 0
    reasons = []
    if n < minimum or coverage < coverage_floor:
        reasons.append("insufficient evidence")
    report = {"total": len(rows), "scored": n, "disagreements": len(rows) - n, "coverage": coverage}
    if n:
        hits = sum(pred["candidate"] == truth["judges"][0] for truth, pred in agreed)
        bounds = interval(hits, n)
        report.update(score=hits / n, score_interval=bounds)
        if bounds[0] < score_floor:
            reasons.append("candidate score")
        if incumbent:
            old = sum(pred["incumbent"] == truth["judges"][0] for truth, pred in agreed)
            wins = sum(
                pred["candidate"] == truth["judges"][0] != pred["incumbent"]
                for truth, pred in agreed
            )
            losses = old - hits + wins
            # Simultaneous intervals for paired win/loss probabilities (Bonferroni).
            win, loss = interval(wins, n, 0.975), interval(losses, n, 0.975)
            delta = [max(-1, win[0] - loss[1]), min(1, win[1] - loss[0])]
            report.update(
                incumbent_score=old / n,
                delta=(hits - old) / n,
                delta_interval=delta,
                prediction_agreement=sum(p["candidate"] == p["incumbent"] for _, p in rows)
                / len(rows),
            )
            if delta[0] < delta_floor:
                reasons.append("paired score change")
    report["reasons"] = reasons
    return report


def evaluate(manifest, run, digest):
    require(
        all(type(v) is int and v == 1 for v in (manifest["version"], run["version"])),
        "unknown format",
    )
    require(run["manifest_sha256"] == digest, "frozen manifest hash mismatch")
    for field in ("method", "scope", "snapshot"):
        require(name(manifest[field], field) == run[field], f"{field} mismatch")
    scopes = manifest["qualified_scopes"]
    require(
        isinstance(scopes, list)
        and all(isinstance(s, str) and s.strip() for s in scopes)
        and len(set(scopes)) == len(scopes),
        "invalid qualification list",
    )
    require(manifest["scope"] in scopes, "scope outside qualification")
    judges = manifest["judges"]
    require(isinstance(judges, list) and len(judges) == 2, "two judge records required")
    for judge in judges:
        name(judge["model"], "judge version")
        name(judge["prompt"], "judge prompt version")
    require(judges[0]["model"] != judges[1]["model"], "two distinct judge models required")
    name(run["candidate"], "candidate version")
    incumbent = manifest["incumbent"]
    if incumbent is not None:
        name(incumbent, "incumbent version")
    require(run["incumbent"] == incumbent, "incumbent mismatch")
    check_splits(manifest["rows"])
    cases = {r["id"]: r for r in manifest["rows"] if r["split"] == "test"}
    predictions = run["predictions"]
    require(
        isinstance(predictions, dict) and set(predictions) == set(cases),
        "prediction ids differ from the held-out inventory",
    )
    slices = manifest["limits"]
    require(isinstance(slices, dict) and "overall" in slices, "missing overall limits")
    groups = {label: [] for label in slices}
    checks = {"known": [], "behaviour": []}
    failed = []
    for key, truth in cases.items():
        pred = predictions[key]
        name(pred["candidate"], "candidate prediction")
        kind = truth["kind"]
        if kind in checks:
            checks[kind].append(key)
            if pred["candidate"] != name(truth["expected"], "known answer"):
                failed.append(key)
            continue
        require(kind == "proxy", "unknown case kind")
        if incumbent:
            name(pred["incumbent"], "incumbent prediction")
        labels = truth["judges"]
        require(isinstance(labels, list) and len(labels) == 2, "two judge labels required")
        for label in labels:
            name(label, "judge label")
        group = name(truth["slice"], "slice")
        require(group != "overall" and group in slices, "missing slice policy")
        groups[group].append((truth, pred))
        groups["overall"].append((truth, pred))
    require(all(checks.values()), "known and behaviour cases required")
    cost = number(run["spend"], 0, float("inf"), "spend")
    cap = number(manifest["spend_cap"], 0, float("inf"), "spend_cap")
    scores = {
        group: score_slice(values, slices[group], incumbent) for group, values in groups.items()
    }
    reasons = [f"{group}: {why}" for group, record in scores.items() for why in record["reasons"]]
    if cost >= cap:
        reasons.append("build reached its spending cap")
    if failed:
        reasons.append("mandatory case failed")
    return {
        "decision": "hold" if reasons else "promote",
        "reasons": reasons,
        "manifest_sha256": digest,
        "scope": run["scope"],
        "method": run["method"],
        "snapshot": run["snapshot"],
        "candidate": run["candidate"],
        "incumbent": incumbent,
        "judges": judges,
        "metric": "exact match against agreeing judges",
        "slices": scores,
        "failed_cases": failed,
        "case_counts": {k: len(v) for k, v in checks.items()},
        "spend": cost,
        "spend_cap": cap,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("predictions", type=Path, nargs="?")
    parser.add_argument(
        "--check-split", action="store_true", help="check actual membership before training"
    )
    args = parser.parse_args()
    if args.check_split == bool(args.predictions):
        parser.error("supply either --check-split or the predictions file")
    try:
        raw = args.manifest.read_bytes()
        if args.check_split:
            check_splits(json.loads(raw)["rows"])
            print(
                json.dumps({"split": "passed", "manifest_sha256": hashlib.sha256(raw).hexdigest()})
            )
            return 0
        result = evaluate(
            json.loads(raw),
            json.loads(args.predictions.read_bytes()),
            hashlib.sha256(raw).hexdigest(),
        )
    except (ValueError, KeyError, TypeError, OSError) as error:
        result = {"decision": "hold", "invalid_evidence": str(error)}
    print(json.dumps(result, allow_nan=False, sort_keys=True))
    return 0 if result["decision"] == "promote" else 1


if __name__ == "__main__":
    sys.exit(main())
