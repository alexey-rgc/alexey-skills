# sidecars/trigger

The Trigger.dev tasks: one task per pipeline step, the tasks that power a GPU host on and off,
and the scheduled watchdog that powers off any host with no live job. A task that powers a
host off, the watchdog included, then asks the provider whether the host is off and reports it
when it is not.

| | |
| --- | --- |
| **Where it deploys** | Trigger.dev, from GitHub |
| **How it starts** | To fill in: the dev command locally; a run is started by the app or a schedule when deployed |
| **Whether it runs locally** | Yes: the same tasks run on this machine during development |
| **Health check** | The Runs page of the Trigger.dev dashboard |

- **Entry point**: `trigger.config.ts`. Every task lives in `src/`.
- A Python step runs code from `sidecars/pipeline/` through Trigger.dev's Python extension.
- Every action that costs money, such as powering a GPU host on, sits behind a switch that is
  off by default.
