"""Exercise the four starter layouts in temporary repositories with a synthetic web package."""

import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

TEMPLATES = Path(__file__).resolve().parents[1] / "skills/tech-stack/templates"


def run(folder, *args, fails=False, env=None):
    result = subprocess.run(list(args), cwd=folder, env=env, capture_output=True, text=True)
    if (result.returncode != 0) != fails:
        raise RuntimeError(f"{folder.name}: {args}\n{result.stdout}\n{result.stderr}")
    return result.stdout + result.stderr


def browser(folder, is_workspace):
    add = ["pnpm", "add", "-D", "-E"]
    if is_workspace:
        add.append("-w")
    run(folder, *add, "@playwright/test@1.65.1")
    run(folder, "pnpm", "exec", "playwright", "install", "chromium")
    spec = folder / "tests/browser/smoke.spec.cjs"
    # The packaged test runs in Chromium. Intercept just the synthetic fixture's URL.
    with spec.open("a") as stream:
        stream.write(
            "\ntest.beforeEach(async ({ page }) => {\n"
            "  await page.route('https://preview.invalid/**', route => route.fulfill({\n"
            "    contentType: 'text/html', body: '<h1>Run history</h1>'\n"
            "  }))\n})\n"
        )
    env = dict(os.environ, TEST_APP_URL="https://preview.invalid", TEST_SMOKE_HEADING="Run history")
    command = ["pnpm", "exec", "playwright", "test", "--config=playwright.preview.cjs"]
    run(folder, *command, env=env)
    env["TEST_SMOKE_HEADING"] = "Missing result"
    run(folder, *command, env=env, fails=True)


def check(folder, layout):
    shutil.copytree(TEMPLATES / layout, folder)
    run(folder, "git", "init", "-q")
    run(folder, "git", "add", ".")
    if layout == "one-off":
        run(folder, "uv", "run", "src/main.py")
        run(folder, "git", "check-ignore", "snapshots/client.csv")
    elif layout == "single-app-python":
        run(folder, "uv", "sync")
        for args in (
            ["sync", "--locked"],
            ["run", "ruff", "check", "."],
            ["run", "ruff", "format", "--check", "."],
            ["run", "pyright"],
            ["run", "pytest", "tests/unit"],
        ):
            run(folder, "uv", *args)
    elif layout == "monorepo":
        run(folder, "pnpm", "install", "--no-frozen-lockfile")
        run(folder, "pnpm", "py:sync")
        run(folder, "pnpm", "install", "--frozen-lockfile")
        for command in ("lint", "lint:py", "typecheck:py", "test"):
            run(folder, "pnpm", command)
        if "not applicable" not in run(folder, "pnpm", "typecheck"):
            raise RuntimeError("empty TypeScript stage was reported as coverage")
        web = folder / "apps/web"
        (web / "index.ts").write_text("export const count: number = 1\n")
        (web / "package.json").write_text(json.dumps({"name": "fixture-web", "private": True}))
        run(folder, "pnpm", "typecheck", fails=True)
        (web / "package.json").write_text(
            json.dumps(
                {
                    "name": "fixture-web",
                    "private": True,
                    "scripts": {"typecheck": "tsc --noEmit index.ts"},
                    "devDependencies": {"typescript": "5.9.3"},
                }
            )
        )
        run(folder, "pnpm", "install", "--no-frozen-lockfile")
        run(folder, "pnpm", "typecheck")
        (web / "index.ts").write_text("export const count: number = 'bad'\n")
        run(folder, "pnpm", "typecheck", fails=True)
        browser(folder, True)
    else:
        # This layout overlays an existing app. Supply the package root and TS entry.
        (folder / "package.json").write_text(
            json.dumps(
                {
                    "name": "fixture-app",
                    "private": True,
                    "packageManager": "pnpm@11.28.5",
                    "scripts": {"typecheck": "tsc --noEmit index.ts"},
                    "devDependencies": {"typescript": "5.9.3"},
                }
            )
        )
        (folder / "index.ts").write_text("export const name = 'preview'\n")
        run(folder, "pnpm", "install", "--no-frozen-lockfile")
        run(folder, "pnpm", "typecheck")
        browser(folder, False)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as temporary:
        for template in ("one-off", "single-app-python", "monorepo", "single-app-typescript"):
            check(Path(temporary) / template, template)
            print(f"Passed {template}", flush=True)
