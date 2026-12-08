# Release workflow

## Configure the project

Use the project's branch policy. A retained experiment branch is a research record. Only `main` feeds deployments. The batch ML migration profile uses an isolated PR preview, a training and evaluation environment called staging, and production serving. Small direct commits remain a workspace option wherever a project permits them. Record the environments and services a project actually operates. Budget preview compute, disk and egress, and remove abandoned branches.

Require the free pre-merge checks on an up-to-date PR under the migration profile. Configure automatic deployments from the same release commit to the applicable targets. Where a provider cannot track the same branch twice, use a second project or a CI deploy explicitly targeting the staging environment. Apply compatible migrations first. Use expand, deploy and later contract migrations across independent rollouts. During a partial deploy, pause consumers requiring the new revision.

## Resolve a preview

All three app templates include [the Python resolver](../scripts/test_environment.py). The workflow gives it the PR number and expected head SHA. It accepts an open, same-repository PR, waits up to five minutes and fails on missing evidence. Use a synthetic-data Supabase parent isolated from production. Limit management credentials to that dedicated preview project or organization. Only trusted same-repository workflows should have those secrets. A fork can run secret-free unit tests.

| GitHub setup | What to configure |
| --- | --- |
| Repository variables | Set `TEST_PREVIEW_COMPONENTS` to applicable names, for example `database,web,tasks`. Set `TEST_SUPABASE_PROJECT_REF`, `TEST_VERCEL_PROJECT_ID` and, for a team, `TEST_VERCEL_TEAM_ID` for the selected components. |
| Database | Enable GitHub integration, per-PR branches, migrations and synthetic seeding. Set `TEST_SUPABASE_ACCESS_TOKEN` with permission to list the preview parent's branches, branch actions and branch keys. Use one active publishable and secret key in each disposable branch. The resolver correlates the latest branch action with its successful GitHub check at the expected SHA before exporting the branch URL and masked keys. Supabase may open several check runs of the same name on one commit and complete only the last, so the resolver reads the latest check run of that name and app on the tested commit, not the one the deployment record names. |
| Web | Give `TEST_VERCEL_TOKEN` read access to preview deployments. The resolver returns the unique deployment URL. Install `@playwright/test` as an exact root dev dependency when creating the web app. Set `TEST_SMOKE_PATH` and the expected accessible `TEST_SMOKE_HEADING`, then adapt `tests/browser/smoke.spec.cjs` to the real critical journey. Configure the optional `TEST_VERCEL_BYPASS` secret for a protected deployment. |
| Tasks | Use Trigger.dev SDK and CLI 4.5.12 or later. Deploy previews with their Git commit as the external deployment ID. The resolver exports `TRIGGER_PREVIEW_BRANCH` and `TRIGGER_EXTERNAL_DEPLOYMENT_ID`. Pass `TEST_TRIGGER_SECRET_KEY` as the SDK's preview-only `TRIGGER_SECRET_KEY` in the deployment test. The project's test triggers its actual main task, waits for completion and checks its stored result and commit. Use a bounded run timeout. |
| Previews receiving another push | A database or task branch can change during a test. Require the PR to remain at the tested SHA at job completion. The workflows check this before reporting success. |

For a web-only app choose `web`. For a Python pipeline without a browser choose only the services it drives. Unit CI runs as soon as the repository is scaffolded. Enable later stages with their first real test. Supabase can seed from `supabase/seed.sql`; connect the project's synthetic fixtures to that script.

## Record the observed release

Copy [observe-release.yml](../assets/observe-release.yml) to `.github/workflows/`, [observe_release.py](../scripts/observe_release.py) to `scripts/`, and [release.example.json](../assets/release.example.json) to `config/release.json`. Enable the workflow when the project's read-only observers exist. Update the database migration revision in the release config with its migration. Use `@commit` for targets deployed every release or an explicit artifact revision for independently deployed components.

Each configured HTTPS observer returns its own environment and component revisions from the running systems. Read the deployed SHA from the running web build, the applied revision from the database and the worker version from a task probe. For serving, enumerate active scopes from the registry and read the bundle used by each serving or batch runner independently. Return only opaque IDs and serve uncached. A project with sensitive IDs can supply its own authenticated read adapter in the observer. Example response:

```json
{"environment":"production","components":{"web":"<actual SHA>","database":"202611190001","tasks":"<actual SHA>"},"models":[{"scope":"sample-category","active":"bundle-8","loaded":"bundle-8"}]}
```

The workflow uploads the observed revisions even on mismatch. Set up failure notifications to the project operator. A health endpoint that echoes the desired commit proves nothing. A rollout that has reached the web host alone is still incomplete. Re-observe after a rollback and keep its record.

## Exchange and model activation

Create a private bucket named `exchange` in its dedicated Supabase project. Apply [exchange-access.sql](../assets/exchange-access.sql) there and review any existing permissive Storage policies. Enroll separate Supabase Auth identities through a trusted provisioning process. Give each workload the publishable key and its own short-lived authenticated session. Reserve secret keys and admin credentials for provisioning. The SQL grants cover fresh, immutable object names.

| Identity | Access |
| --- | --- |
| Production exporter | Create objects under `snapshots/` |
| Experiment | Read exactly the assigned snapshot, read/write one run prefix under `experiments/`, until expiry |
| Official build publisher | Read snapshots and create objects under `candidates/` |
| Production importer | Read candidates, verify all referenced bytes and the green report, then use its dedicated production identity to activate |

Large multi-file snapshots can be packaged into one archive or given a project-specific manifest and explicit object grants. Downloaded real data and derived client outputs have a deletion date and live outside Git. Expiring a URL ends access to the link. The operator deletes the downloaded bytes and records completion.

The trusted publisher uploads the model, outputs and JSON evaluation first, then `manifest.json` in an immutable bundle directory. [bundle.schema.json](../assets/bundle.schema.json) defines the candidate. `bundle_id` is also the evaluation report's `candidate`. Production downloads only from the eligible candidate prefix. In a private temporary directory run `uv run scripts/verify_bundle.py BUNDLE_DIR --schema assets/bundle.schema.json`. Copy [the verifier](../scripts/verify_bundle.py) and schema together. Supply the private download directory from the trusted candidate prefix to the importer.

Apply [model-releases.sql](../assets/model-releases.sql) in production. Enroll only the production importer's production Auth user in `model_release.operators`. Set `PRODUCTION_SUPABASE_URL`, `PRODUCTION_PUBLISHABLE_KEY` and `PRODUCTION_IMPORTER_ACCESS_TOKEN` on that worker. Its automated entry point uses the same verifier with `--activate`. It calls `activate_verified_bundle` only after the trusted report and all file digests pass. `withdraw_bundle(scope, restore)` restores a previously registered bundle for the same scope. Keep withdrawn bytes long enough to regenerate affected deliveries. Enroll the serving or observer identity in `model_release.readers`; its `active_model_bundles()` RPC returns the active scope and bundle identifiers.

## Acceptance on a disposable project

Configure these integrations on the disposable repository and set the observer workflow as above. Open a PR containing one small compatible migration and a distinguishable web or task output. The packaged PR job must exercise its own database and deployment at the PR head. A second push must produce a new check for the new SHA. Merge once. The packaged observation job must see the intended revisions on all configured environments from this one push. In the disposable model registry, import a green fixture bundle and verify its active and loaded IDs. Submit a known-case failure and check that the original model remains active. Retain the PR check, release record and evaluation decision. Hosted acceptance needs working projects, credentials, observers and a project's own task or browser journey.

Provider references: [Supabase branching](https://supabase.com/docs/guides/deployment/branching), [preview billing](https://supabase.com/docs/guides/platform/manage-your-usage/branching), [Trigger.dev version pinning](https://trigger.dev/docs/deployment/version-skew-protection), [Vercel deployment URLs](https://vercel.com/docs/deployments/generated-urls).
