"""Exercise the installed plugin using disposable evidence, registry inputs and preview responses."""

import copy
import hashlib
import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from jsonschema import ValidationError

ROOT = Path(__file__).resolve().parents[1]
STACK = ROOT / "skills/tech-stack"
EVAL = ROOT / "skills/model-evaluation"
SHA = "a" * 40


def module(path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


preview = module(STACK / "scripts/test_environment.py")
observer = module(STACK / "scripts/observe_release.py")
import_candidate = module(STACK / "scripts/verify_bundle.py").import_candidate


class Acceptance(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.manifest = json.loads((EVAL / "examples/manifest.json").read_text())
        self.run = json.loads((EVAL / "examples/predictions.json").read_text())

    def evaluate(self):
        raw = json.dumps(self.manifest).encode()
        self.run["manifest_sha256"] = hashlib.sha256(raw).hexdigest()
        (self.root / "evidence.json").write_bytes(raw)
        (self.root / "predictions.json").write_text(json.dumps(self.run))
        proc = subprocess.run(
            [
                sys.executable,
                str(EVAL / "scripts/evaluate.py"),
                "evidence.json",
                "predictions.json",
            ],
            cwd=self.root,
            capture_output=True,
            text=True,
        )
        report = json.loads(proc.stdout)
        self.assertEqual(proc.returncode == 0, report["decision"] == "promote")
        return report

    def test_paired_comparison_and_coverage(self):
        report = self.evaluate()
        self.assertEqual(report["decision"], "promote")
        overall = report["slices"]["overall"]
        self.assertEqual((overall["total"], overall["scored"], overall["delta"]), (5, 4, 0.25))
        self.assertLess(overall["score_interval"][0], overall["score"])
        self.assertLess(overall["delta_interval"][0], overall["delta"])

    def test_hold_each_failure_independently(self):
        def insufficient(m, r):
            for row in m["rows"]:
                if row.get("kind") == "proxy" and row["id"] != "case-3":
                    row["judges"] = ["yes", "no"]

        def empty_slice(m, r):
            m["limits"]["rare"] = m["limits"]["standard"]

        def leak(m, r):
            m["rows"][0]["group"] = m["rows"][2]["group"]

        def failed_case(m, r):
            r["predictions"]["case-8"]["candidate"] = "no"

        def failed_behaviour(m, r):
            r["predictions"]["case-9"]["candidate"] = "no"

        def omit(m, r):
            del r["predictions"]["case-7"]

        def excluded_scope(m, r):
            m["qualified_scopes"] = "other-sample-category"

        def spend(m, r):
            r["spend"] = m["spend_cap"]

        saved = (self.manifest, self.run)
        for change in (
            insufficient,
            empty_slice,
            leak,
            failed_case,
            failed_behaviour,
            omit,
            excluded_scope,
            spend,
        ):
            with self.subTest(change=change.__name__):
                self.manifest, self.run = copy.deepcopy(saved)
                change(self.manifest, self.run)
                self.assertEqual(self.evaluate()["decision"], "hold")

    def test_first_release(self):
        self.manifest["incumbent"] = self.run["incumbent"] = None
        self.assertEqual(self.evaluate()["decision"], "promote")

    def test_bundle_import(self):
        schema = json.loads((STACK / "assets/bundle.schema.json").read_text())
        bundle = {k: self.run[k] for k in ("scope", "method", "snapshot", "version")}
        bundle.update(bundle_id=self.run["candidate"], commit=SHA, files={})

        def write(report):
            for kind, raw in {
                "model": b"fixture weights",
                "outputs": b"fixture output",
                "evaluation": json.dumps(report).encode(),
            }.items():
                (self.root / kind).write_bytes(raw)
                bundle["files"][kind] = {"path": kind, "sha256": hashlib.sha256(raw).hexdigest()}
            (self.root / "manifest.json").write_text(json.dumps(bundle))

        write(self.evaluate())
        active = {"sample-category": "incumbent"}

        def submit(payload):
            active[payload["p_scope"]] = payload["p_bundle"]

        self.assertEqual(import_candidate(self.root, schema, submit), self.run["candidate"])
        self.assertEqual(active["sample-category"], "model-8")
        (self.root / "model").write_bytes(b"different bytes")
        with self.assertRaisesRegex(ValueError, "digest mismatch"):
            import_candidate(self.root, schema, submit)
        self.run["candidate"] = bundle["bundle_id"] = "model-9"
        self.run["predictions"]["case-8"]["candidate"] = "no"
        write(self.evaluate())
        with self.assertRaisesRegex(ValueError, "did not approve"):
            import_candidate(self.root, schema, submit)
        self.assertEqual(active["sample-category"], "model-8")
        del bundle["commit"]
        (self.root / "manifest.json").write_text(json.dumps(bundle))
        with self.assertRaises(ValidationError):
            import_candidate(self.root, schema, submit)

    def test_one_merge_observed_in_both_environments(self):
        cfg = json.loads((STACK / "assets/release.example.json").read_text())
        live = {
            target["url"]: {
                "environment": name,
                "components": {
                    k: SHA if v == "@commit" else v for k, v in target["expected"].items()
                },
                "models": [{"scope": "x", "active": "m1", "loaded": "m1"}],
            }
            for name, target in cfg["environments"].items()
        }
        prod = live[cfg["environments"]["production"]["url"]]
        self.assertTrue(observer.observe(cfg, SHA, live.__getitem__)["verified"])
        revisions = prod["components"]
        prod["components"] = ["invalid"]
        self.assertFalse(observer.observe(cfg, SHA, live.__getitem__)["verified"])
        prod["components"] = revisions
        inventory = prod["models"]
        prod["models"] = [{"scope": 1, "active": True, "loaded": True}]
        self.assertFalse(observer.observe(cfg, SHA, live.__getitem__)["verified"])
        prod["models"] = inventory
        prod["components"]["tasks"] = "previous"
        self.assertFalse(observer.observe(cfg, SHA, live.__getitem__)["verified"])
        prod["components"]["tasks"] = SHA
        prod["models"][0]["loaded"] = "previous"
        self.assertFalse(observer.observe(cfg, SHA, live.__getitem__)["verified"])


class PreviewTest(unittest.TestCase):
    def setUp(self):
        self.env = dict(
            GH_TOKEN="test",
            GITHUB_REPOSITORY="org/repo",
            TEST_SUPABASE_PROJECT_REF="p" * 20,
            TEST_SUPABASE_ACCESS_TOKEN="db-test",
            TEST_VERCEL_TOKEN="web-test",
            TEST_VERCEL_PROJECT_ID="web-id",
            TEST_PREVIEW_COMPONENTS="database,web,tasks",
        )
        self.pr = {
            "state": "open",
            "head": {"ref": "dev/work", "sha": SHA, "repo": {"full_name": "org/repo"}},
        }
        self.branch = {
            "project_ref": "r" * 20,
            "parent_project_ref": "p" * 20,
            "git_branch": "dev/work",
            "pr_number": 1,
            "persistent": False,
            "is_default": False,
            "id": "branch",
        }
        self.check = self.check_run("completed", "success", "2026-11-19T10:00:00Z")
        self.checks = [self.check]
        self.web = {
            "url": "app-b1.vercel.app",
            "target": None,
            "meta": {"githubCommitRef": "dev/work", "githubCommitSha": SHA},
        }
        self.requests = []

    @staticmethod
    def check_run(status, conclusion, started_at):
        return {
            "head_sha": SHA,
            "name": "Supabase Preview",
            "app": {"id": 7},
            "status": status,
            "conclusion": conclusion,
            "started_at": started_at,
        }

    def read(self, url, token):
        self.requests.append(url)
        if "/pulls/" in url:
            return self.pr
        if url.endswith("/branches"):
            return [self.branch]
        if "/actions?" in url:
            return [{"branch_id": "branch", "check_run_id": 32, "created_at": "2026-11-19"}]
        if f"/commits/{SHA}/check-runs?" in url:
            return {"check_runs": self.checks}
        if "/check-runs/" in url:
            return self.check
        if "/api-keys" in url:
            return [{"type": k, "api_key": k} for k in ("publishable", "secret")]
        if "/deployments?" in url:
            return {"deployments": [self.web]}
        raise AssertionError(url)

    def resolve(self):
        return preview.resolve(self.env, 1, SHA, self.read)

    def test_selected_targets(self):
        result = self.resolve()
        self.assertEqual(result["TEST_APP_URL"], "https://app-b1.vercel.app")
        self.assertEqual(result["TEST_SUPABASE_URL"], "https://" + "r" * 20 + ".supabase.co")
        self.assertEqual(result["TRIGGER_PREVIEW_BRANCH"], "dev/work")
        self.assertEqual(result["TRIGGER_EXTERNAL_DEPLOYMENT_ID"], SHA)

    def test_wrong_web_commit(self):
        self.web["meta"]["githubCommitSha"] = "0" * 40
        with self.assertRaises(preview.Waiting):
            self.resolve()

    def test_wrong_migration_commit(self):
        self.check["head_sha"] = "0" * 40
        with self.assertRaises(preview.Waiting):
            self.resolve()
        self.assertFalse(any("/api-keys" in url for url in self.requests))

    def test_named_check_stuck_but_latest_succeeded(self):
        # Supabase opens several check runs on one commit and completes only the last.
        self.check.update(status="in_progress", conclusion=None)
        self.checks.append(self.check_run("completed", "success", "2026-11-19T10:05:00Z"))
        result = self.resolve()
        self.assertEqual(result["TEST_SUPABASE_URL"], "https://" + "r" * 20 + ".supabase.co")
        self.assertEqual(result["TEST_SUPABASE_PUBLISHABLE_KEY"], "publishable")
        self.assertEqual(result["TEST_SUPABASE_SECRET_KEY"], "secret")

    def test_latest_check_in_progress_waits(self):
        self.checks.append(self.check_run("in_progress", None, "2026-11-19T10:05:00Z"))
        with self.assertRaises(preview.Waiting):
            self.resolve()
        self.assertFalse(any("/api-keys" in url for url in self.requests))

    def test_latest_check_failed_refused(self):
        self.checks.append(self.check_run("completed", "failure", "2026-11-19T10:05:00Z"))
        with self.assertRaises(ValueError):
            self.resolve()
        self.assertFalse(any("/api-keys" in url for url in self.requests))

    def test_latest_check_skipped_waits(self):
        self.checks.append(self.check_run("completed", "skipped", "2026-11-19T10:05:00Z"))
        with self.assertRaises(preview.Waiting):
            self.resolve()

    def test_latest_check_listed_for_same_name_and_app(self):
        self.resolve()
        listed = [
            urlsplit(url)
            for url in self.requests
            if urlsplit(url).path.endswith(f"/commits/{SHA}/check-runs")
        ]
        self.assertEqual(len(listed), 1)
        self.assertEqual(listed[0].netloc, "api.github.com")
        self.assertEqual(listed[0].path, f"/repos/org/repo/commits/{SHA}/check-runs")
        self.assertEqual(
            parse_qs(listed[0].query),
            {"filter": ["latest"], "check_name": ["Supabase Preview"], "app_id": ["7"]},
        )

    def test_default_database_refused(self):
        self.branch["is_default"] = True
        with self.assertRaises(preview.Waiting):
            self.resolve()

    def test_moved_pr_refused(self):
        self.pr["head"]["sha"] = "b" * 40
        with self.assertRaises(ValueError):
            self.resolve()
        self.assertEqual(len(self.requests), 1)

    def test_template_copies(self):
        source = (STACK / "scripts/test_environment.py").read_bytes()
        for target in ("monorepo", "single-app-python", "single-app-typescript"):
            self.assertEqual(
                source, (STACK / "templates" / target / "scripts/test_environment.py").read_bytes()
            )


if __name__ == "__main__":
    unittest.main()
