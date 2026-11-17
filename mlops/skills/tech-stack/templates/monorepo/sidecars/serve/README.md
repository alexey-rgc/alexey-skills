# sidecars/serve

Serves a trained model over HTTP.

| | |
| --- | --- |
| **Where it deploys** | The GPU host. The provider is recorded under `choices` in `rgc-engineering.yaml` |
| **How it starts** | To fill in. A scheduled task opens and closes the serving window; outside it, a call fails at once and says so |
| **Whether it runs locally** | To fill in |
| **Health check** | To fill in: the path the owning task waits on before it sends work |

- **Stack**: Python, FastAPI with uvicorn, in the uv workspace. Copy the pattern of `sidecars/pipeline/`.
- **Entry point**: one, the service.
- **Calls**: over HTTPS, behind a bearer token. No SSH tunnel from a task to the host.
