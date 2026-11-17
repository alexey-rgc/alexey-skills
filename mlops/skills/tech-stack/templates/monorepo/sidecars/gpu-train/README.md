# sidecars/gpu-train

The training and fine-tuning service on the GPU host.

| | |
| --- | --- |
| **Where it deploys** | The GPU host. The provider is recorded under `choices` in `rgc-engineering.yaml` |
| **How it starts** | To fill in. A Trigger.dev task powers the host on, owns it, and powers it off when the job ends |
| **Whether it runs locally** | To fill in |
| **Health check** | To fill in: the path the owning task waits on before it sends work |

- **Stack**: Python, FastAPI with uvicorn, in the uv workspace. Copy the pattern of `sidecars/pipeline/`.
- **Entry point**: one, the service.
- **Calls**: over HTTPS, behind a bearer token. No SSH tunnel from a task to the host.
- **Progress**: a job that can run over about 15 minutes writes its progress to database rows.
- **Checkpoints**: the job saves its training state at regular intervals (weights, optimiser,
  schedule, step, and whatever else a resume needs) and copies it off the host to a bucket. A
  run must survive a crash, or the host being reclaimed or wiped, and resume from its last
  checkpoint.
