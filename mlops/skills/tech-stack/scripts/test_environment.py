"""Resolve an open GitHub PR's preview at a specific commit for a CI test job."""

import argparse
import json
import os
import re
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


class Waiting(RuntimeError):
    """A required preview deployment has not completed."""


def get(url, token):
    request = Request(
        url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"}
    )
    try:
        with urlopen(request, timeout=15) as response:
            return json.load(response)
    except HTTPError as error:
        if error.code in (429, 500, 502, 503, 504):
            raise Waiting(f"provider returned HTTP {error.code}") from None
        raise ValueError(f"preview provider refused request (HTTP {error.code})") from None
    except (TimeoutError, URLError) as error:
        raise Waiting("preview provider unavailable") from error


def checked_pr(read, env, repo_api, number, sha):
    pr = read(f"{repo_api}/pulls/{number}", env["GH_TOKEN"])
    head = pr["head"]
    if (
        pr["state"] != "open"
        or head["repo"]["full_name"] != env["GITHUB_REPOSITORY"]
        or head["sha"] != sha
    ):
        raise ValueError("expected an open same-repository PR at the tested commit")
    return head["ref"]


def require_migrated(read, repo_api, gh_token, check_run_id, sha):
    """Raises unless Supabase's deployment check on `sha` has completed with success."""
    opened = read(f"{repo_api}/check-runs/{check_run_id}", gh_token)
    if opened["head_sha"] != sha:
        raise Waiting(
            "waiting for database migrations at the tested commit: the latest "
            f"deployment is for {opened['head_sha'][:7]}"
        )
    # Supabase opens several check runs of one name on a commit and completes only the last:
    # the one a deployment names stays in progress for ever (seen 2026-12-08). The verdict
    # is the latest check run of that name, from the same GitHub app, on the tested commit.
    query = urlencode({"check_name": opened["name"], "app_id": opened["app"]["id"]})
    listed = read(f"{repo_api}/commits/{sha}/check-runs?filter=latest&{query}", gh_token)
    checks = listed["check_runs"]
    if not checks:
        raise Waiting("waiting for the database deployment check")
    check = max(checks, key=lambda c: c["started_at"])
    if check["status"] != "completed" or check["conclusion"] in ("skipped", "neutral"):
        raise Waiting(
            "waiting for database migrations at the tested commit: the check is "
            f"{check['status']}, {check['conclusion']}"
        )
    if check["conclusion"] != "success":
        raise ValueError("preview database deployment failed")


def database(read, env, branch, number, sha):
    repo_api = "https://api.github.com/repos/" + env["GITHUB_REPOSITORY"]
    token = env["TEST_SUPABASE_ACCESS_TOKEN"]
    base = "https://api.supabase.com/v1/projects"
    parent = env["TEST_SUPABASE_PROJECT_REF"]
    branches = read(f"{base}/{parent}/branches", token)
    matches = [
        b
        for b in branches
        if b.get("pr_number") == number
        and b.get("git_branch") == branch
        and b.get("parent_project_ref") == parent
        and b.get("is_default") is False
        and b.get("persistent") is False
        and not b.get("with_data")
    ]
    if len(matches) != 1:
        raise Waiting("waiting for an isolated synthetic-data database branch")
    item = matches[0]
    ref = item["project_ref"]
    if ref == parent or not re.fullmatch("[a-z]{20}", ref):
        raise ValueError("invalid preview database identity")
    actions = read(f"{base}/{ref}/actions?limit=10", token)
    runs = [a for a in actions if a["branch_id"] == item["id"]]
    if not runs:
        raise Waiting("waiting for the database deployment")
    latest = max(runs, key=lambda a: a["created_at"])
    if not latest.get("check_run_id"):
        raise Waiting("waiting for the database deployment check")
    require_migrated(read, repo_api, env["GH_TOKEN"], int(latest["check_run_id"]), sha)
    keys = read(f"{base}/{ref}/api-keys?reveal=true", token)
    result = {"TEST_SUPABASE_URL": f"https://{ref}.supabase.co"}
    for kind in ("publishable", "secret"):
        selected = [k["api_key"] for k in keys if k.get("type") == kind and k.get("api_key")]
        if len(selected) != 1:
            raise ValueError(f"preview requires one active {kind} key")
        result[f"TEST_SUPABASE_{kind.upper()}_KEY"] = selected[0]
    return result


def web(read, env, branch, sha):
    query = {
        "projectId": env["TEST_VERCEL_PROJECT_ID"],
        "state": "READY",
        "meta-githubCommitSha": sha,
        "meta-githubCommitRef": branch,
    }
    if env.get("TEST_VERCEL_TEAM_ID"):
        query["teamId"] = env["TEST_VERCEL_TEAM_ID"]
    response = read(
        "https://api.vercel.com/v6/deployments?" + urlencode(query), env["TEST_VERCEL_TOKEN"]
    )
    for deployment in response["deployments"]:
        meta = deployment.get("meta", {})
        if (
            deployment.get("target") in (None, "preview")
            and not deployment.get("customEnvironmentIds")
            and meta.get("githubCommitSha") == sha
            and meta.get("githubCommitRef") == branch
            and re.fullmatch(r"[a-z0-9-]+\.vercel\.app", deployment["url"])
        ):
            return "https://" + deployment["url"]
    raise Waiting("waiting for a ready commit-specific web deployment")


def resolve(env, number, sha, read=get):
    if not re.fullmatch("[0-9a-f]{40}", sha) or number <= 0:
        raise ValueError("expected a PR number and full commit SHA")
    parts = set(env["TEST_PREVIEW_COMPONENTS"].split(","))
    if not parts <= {"database", "web", "tasks"}:
        raise ValueError(
            "set TEST_PREVIEW_COMPONENTS to comma-separated database,web,tasks as applicable"
        )
    repo_api = "https://api.github.com/repos/" + env["GITHUB_REPOSITORY"]
    branch = checked_pr(read, env, repo_api, number, sha)
    result = {"TEST_COMMIT_SHA": sha}
    if "database" in parts:
        result.update(database(read, env, branch, number, sha))
    if "web" in parts:
        result["TEST_APP_URL"] = web(read, env, branch, sha)
    if "tasks" in parts:
        result.update(TRIGGER_PREVIEW_BRANCH=branch, TRIGGER_EXTERNAL_DEPLOYMENT_ID=sha)
    checked_pr(read, env, repo_api, number, sha)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["branch"])
    parser.add_argument("--pr", type=int, required=True)
    parser.add_argument("--sha", required=True)
    args = parser.parse_args()
    deadline = time.monotonic() + 300
    while True:
        try:
            result = resolve(os.environ, args.pr, args.sha)
            break
        except Waiting as error:
            if time.monotonic() >= deadline:
                sys.exit(str(error))
            time.sleep(5)
        except (KeyError, ValueError) as error:
            sys.exit(f"preview setup: {error}")
    for key, value in result.items():
        if not value or any(ord(c) < 32 for c in value):
            sys.exit(f"invalid value for {key}")
    with Path(os.environ["GITHUB_ENV"]).open("a") as output:
        for key, value in result.items():
            if key.endswith("_KEY"):
                print("::add-mask::" + value.replace("%", "%25"))
            print(f"{key}={value}", file=output)


if __name__ == "__main__":
    main()
