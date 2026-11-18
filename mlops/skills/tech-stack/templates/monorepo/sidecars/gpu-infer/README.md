# sidecars/gpu-infer

Batch embedding and prediction, or a self-hosted model, on the GPU host.

| | |
| --- | --- |
| **Where it deploys** | The GPU host. The provider is recorded under `choices` in `rgc-engineering.yaml` |
| **How it starts** | To fill in. A Trigger.dev task powers the host on, owns it, powers it off when the job ends, and checks with the provider that it is off |
| **Whether it runs locally** | To fill in |
| **Health check** | To fill in: the path the owning task waits on before it sends work |

- **Stack**: Python, FastAPI with uvicorn, in the uv workspace. Copy the pattern of `sidecars/pipeline/`.
- **Entry point**: one, the service.
- **Calls**: over HTTPS, behind a bearer token. No SSH tunnel from a task to the host.
- **Progress**: a job that can run over a minute writes its progress to database rows.
- **Checkpoints**: a long batch records how far it got at regular intervals and copies its
  partial results off the host to a bucket, so a crash or a reclaimed host costs one interval,
  not the run.
