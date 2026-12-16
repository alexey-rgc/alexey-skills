# Review instructions

Report only problems introduced or materially worsened by this PR. Cite the relevant contract, policy or observable failure. Omit taste, speculative rewrites, unrelated debt and anything a recorded decision settles (<replace with where the project records its decisions>).

## Structural integrity

Trace a changed entry point to its consumers and back. Check for reversed dependency edges, new cycles, bypassed ownership or authorization, and duplicated sources of truth. Compare changed producers with all readers, including deployed older versions. Check schema rollout order, retries, partial failure, error propagation, and whether tests still prove the invariant. Look for stale operating instructions.

Example — A writer starts emitting a new enum value while a deployed reader rejects unknown values. Cite both sites, show the failing input and recommend deploying a tolerant reader first. An unchanged cycle elsewhere is out of scope.

## Severity

- Blocker — demonstrable wrong results, data loss, exposed credentials, an access violation, a weakened safeguard, or a breach of an explicit mandatory project rule.
- Major — substantive risk, missing regression coverage, misleading documentation or a structural regression with a concrete consequence.
- Minor — anything else. Do not report it.
