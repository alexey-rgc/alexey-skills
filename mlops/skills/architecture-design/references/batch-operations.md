# Operating a released batch model

One operator owns each scope, the release record, and delivery status. Keep a run ledger keyed by scope, snapshot, code and bundle. Every delivered output records its run and destination. The production operator can pause delivery for one scope while preserving incoming data and queued work.

| Signal | First action | Evidence for resuming delivery |
| --- | --- | --- |
| Missing or late output | Inspect the oldest job, upstream watermark and last durable checkpoint. Resume the same logical run. | Expected partitions, counts and freshness verified for the delivery window |
| Input drift or rising rejected rows | Compare slice counts, units and missingness with the bundle reference; isolate the affected source. | A documented input change, corrected feed or qualified rebuild restores the agreed bounds |
| Known cases fail or prediction mix shifts | Hold affected delivery. Replay the same raw examples through the training and serving transformations, comparing feature names, values, defaults and versions. | Corrected transformation or previous bundle passes the actual serving path and slice checks |
| Model or code mismatch | Read independent web, database, task and loaded-bundle revisions. Restore the previous compatible release or finish the partial rollout. | Observer records the intended revisions and a scoped dry run succeeds |
| Unexpected spend | Pause new paid jobs, check outstanding reservations, retries and orphaned hosts. | Outstanding work reconciled, cap enforced and owner can see the resulting cost |

For a high-impact change, start with one category or compare a held delivery to the incumbent on the same inputs. Define the decision metric, stopping threshold and observation window before rollout. A routine green build can promote automatically.

## Repair a delivery

1. Pause the affected scope. Record the first bad run, last good bundle and input watermark.
2. Restore a compatible bundle and confirm which one the runner actually loads.
3. Use the ledger to list affected outputs and downstream destinations. Regenerate into a new version from the recorded inputs. Retain originals and lineage.
4. Compare known cases, per-slice counts, coverage and changed rows before re-delivery. Use the existing delivery idempotency key or a versioned correction according to the consumer contract.
5. Resume from the recorded watermark. Record whom the operator notified, the corrected delivery IDs, and one regression case for the original failure.
