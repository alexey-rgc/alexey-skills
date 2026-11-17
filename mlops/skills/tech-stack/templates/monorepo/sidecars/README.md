# sidecars/

Everything deployed outside Vercel, one folder per sidecar, one entry point each: Trigger.dev's
tasks, Python that runs, a service of its own, a GPU service.

Each sidecar's `README.md` says where it deploys, how it starts, whether it runs locally and its
health check. A Python sidecar has a `pyproject.toml` and a small `package.json` whose scripts
call `uv run`, so Turborepo can run it: `pipeline/` is the pattern to copy.
