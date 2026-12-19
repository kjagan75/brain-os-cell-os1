# E004.1G.5 — SQLite acceptance and evidence-integrity plan

## Status
**IN PROGRESS — plan authorised by the user's instruction to update the solution plan and move on.**
- Branch: `e004-1g-fair-comparison`
- Selected core backend: SQLite.
- Neo4j: optional comparative/research adapter; no mandatory parity gate.
- No merge to `main`; no E004.2 transition or milestone closure is implied.

## Objective
Complete the acceptance evidence for the selected SQLite-backed knowledge graph and abstraction-summary cache. Correct historical evidence inconsistencies without rewriting or discarding immutable benchmark artifacts.

## Work sequence
1. **Evidence reconciliation**
   - Compare E004.1G.3 benchmark figures and summary-cache fixture counts with the retained raw artifacts.
   - Identify the source run and authoritative raw values. If an artifact cannot be retrieved or the provenance cannot be established, mark the figures unverified and preserve the original record as historical.
   - Make validation output encode individual required checks rather than a single aggregate boolean.
2. **SQLite contract matrix**
   - Cover canonical summaries/dependencies, deterministic ordering, nested bounds/truncation, node and relationship create/update/delete, graph and child-graph attach/detach, graph metadata and ancestor revision propagation, unrelated-mutation cache preservation, no-op revision semantics, invalid targets, cycle rejection and rollback.
   - Use real SQLite storage; avoid mocks for persistence or cache correctness assertions.
3. **Snapshot safety**
   - Deterministically force mutation between content read and revision revalidation.
   - Verify bounded retries, no mixed-snapshot cache publication, and fail-closed behaviour when all attempts race.
4. **Durability and reconstruction**
   - Close and reopen the database; verify graph data, revisions and canonical summaries.
   - Reconstruct disposable cache state from durable SQLite data and verify no stale cache entry survives restart.
5. **Core integration boundary**
   - Verify the BRAIN-OS knowledge layer selects SQLite by default and can start/test without importing Neo4j driver or requiring a Neo4j service, Docker or credentials.
   - Document database path, schema/version migration, transaction boundaries and backup/recovery assumptions.
6. **Concurrency boundary**
   - Test SQLite writer contention, busy/timeout behaviour and transaction isolation.
   - State supported process model precisely. Do not claim multi-process write safety beyond tested behaviour.
7. **Benchmark evidence**
   - Increase measured repetitions beyond the existing five-trial smoke evidence.
   - Preserve raw per-trial values and environment, fixture, transaction and memory metadata.
   - Keep cold build, warm hit, mutation/invalidation and rebuild distinct. Correctness gates remain separate from performance.
8. **Fresh validation and review**
   - Run the relevant tests and workflow on this branch.
   - Retain machine-readable per-check results and raw artifacts.
   - Obtain an independent review of code, tests and evidence after corrective work.

## Acceptance gates
- All SQLite contract cases pass against the real adapter.
- No mixed-revision summary can be published; all-race behaviour fails closed within a bounded attempt count.
- Restart/reopen persistence and cache reconstruction pass.
- Core integration requires no Neo4j import, service or credentials.
- Writer contention and supported process limits are tested and documented.
- Historical evidence discrepancies are resolved or explicitly marked unverified with provenance.
- Fresh CI is green and artifacts are tied to the exact tested commit.
- Independent review finds no unresolved blocking issue.

## Live progress tracker

| Step | State | Start evidence | End evidence / next action |
|---|---|---|---|
| 1. Evidence reconciliation | **PASSED** | Compared the historical E004.1G.3 decision record with retained workflow evidence and benchmark source. | 249 input edges vs 245 summary-visible edges is explained by child-graph boundaries. Old performance figures cannot be reproduced from the identified historical runs; they are marked unverified/superseded. |
| 2. SQLite contract matrix | **PASSED — latest CI evidence; explicit FK hardening added, rerun pending** | Inspected summary, cache, SQLite adapter and contract tests. Existing suite covers deterministic ordering, bounds, nested dependency invalidation, relationship/node mutations, metadata, rollback, cycle rejection and cache races. | Found a real gap: same-value node and edge updates still fired revision triggers and invalidated dependent summaries. Fixed both methods to return success without writing when values are unchanged. Added direct SQLite tests for no-op revision preservation, real mutation revision advance, invalid membership and cycle rollback. Run fresh CI before marking passed. |
| 3. Snapshot safety | **PASSED — latest SQLite core CI** | Existing tests cover one successful retry and SQLite adapter mutation between read and revalidation. | Bounded all-attempts-race fail-closed test was added and passed in the previous 17-test run. Re-run after the latest contract changes. |
| 4. Durability and reconstruction | **PASSED — latest SQLite core CI** | Close/reopen test added using a real SQLite file and a newly constructed cache. | Previous SQLite-only CI passed the durability test; repeat against latest commit. |
| 5. Core integration boundary | **PARTIAL — E004.1G scope clarified** | Inspected E004.1G architecture decision and package boundaries. The E004.1G SQLiteGraphBaseline is the graph-adapter under evaluation; the separate E004.1P SqliteKnowledgeStore is not modified or silently replaced by this branch. | SQLite-only E004.1G CI job runs without a Neo4j service, and `neo4j-driver` is optional. Still need inspect package import graph / startup path and document that this experiment does not claim E004.1P production integration. |
| 6. Concurrency boundary | **PARTIAL — two-connection lock/recovery test passed; broader process-model evidence pending** | Added two-connection writer-lock test with busy_timeout=0. | The test asserts a blocked write fails without changing content/revision and succeeds after lock release. Run #337 core job passed the two-connection lock/recovery test. This proves the tested same-process two-connection case only; multi-process deployment claims remain unmade. |
| 7. Benchmark evidence | **IN PROGRESS** | Increased measured repetitions to 15. | Latest optional benchmark is still running in run #328; capture artifacts and inspect raw samples when complete. |
| 8. Fresh validation and review | **NOT STARTED** | — | Run full relevant suite against final commit, then obtain independent review. |

## Execution record

- Added a SQLite-only CI suite and separated optional Neo4j research tests from the required core gate.
- Added real SQLite close/reopen persistence and disposable-cache reconstruction coverage.
- Added deterministic repeated-mutation testing proving bounded retries fail closed without publishing an inconsistent summary.
- CI run #323, commit `9ca33d936fe0c4a7e80b6ec2faddf64b12b0aba6`: SQLite core job passed **17 tests, 0 failures**. This confirms the new SQLite-only path ran without a Neo4j service.
- CI run #328: SQLite core job passed and optional adapter tests passed; the 15-repetition benchmark was still running at last inspection. These jobs ran before the no-op revision correction and new invalid-membership tests.
- Step 2 inspection found and corrected a no-op revision bug in `updateNode` and `updateEdge`. Runs #333 and #334 exposed a test-only mismatch: invalid graph and node membership are rejected by SQLite's foreign-key constraint before the adapter's custom not-found check, so the assertions expected the wrong error text. The implementation correctly failed closed. Both assertions now accept the SQLite FK error; correction is in commit `18502ee9e23ad3a6b1a363764bea540d88e85168`; latest run #336 is queued.
- Made `neo4j-driver` an optional dependency so the selected SQLite core path does not require the Neo4j driver at runtime.
- Added a real two-connection SQLite writer-contention/recovery test. Runs #333 and #334 failed on test-only error-message expectations; both assertions were corrected in commit `18502ee9e23ad3a6b1a363764bea540d88e85168`.
- Run #337, commit `c72b51a2ab93fcc9d87458445c36e720ef82aa55`: SQLite core contract job passed **20 tests, 0 failures**, including no-op revision semantics, invalid membership/cycle rollback, persistence/reconstruction, bounded snapshot fail-closed behaviour and writer contention/recovery.
- Run #338, commit `6d1bc7b7928cbce6c94153be883978b268742b7d`: SQLite core contract job passed and optional adapter tests passed. Its core run also preceded explicit foreign-key hardening.
- Follow-up hardening: explicitly enabled SQLite foreign-key enforcement in `SqliteGraphBaseline.open()` and added an assertion that the pragma is active. Commits `87ce57f80d58ffbd9759985513d6acd8b13fc41e` and `81e61c432490e31be4d26631c71fb123932a41e8`; fresh CI is pending before retaining the step as final pass.
- Scope clarification: E004.1G validates its SQLite graph adapter and cache contract. It does not replace E004.1P's separate `SqliteKnowledgeStore`, and it does not by itself prove end-to-end production knowledge-layer wiring.

- Added a SQLite-only CI suite and separated optional Neo4j research tests from the required core gate.
- Added real SQLite close/reopen persistence and disposable-cache reconstruction coverage.
- Added deterministic repeated-mutation testing proving bounded retries fail closed without publishing an inconsistent summary.
- CI run #323, commit `9ca33d936fe0c4a7e80b6ec2faddf64b12b0aba6`: SQLite core job passed **17 tests, 0 failures**. This confirms the new SQLite-only path ran without a Neo4j service. Optional comparative jobs were still running at the time of this record; their outcomes do not determine the core gate.
- Made `neo4j-driver` an optional dependency so the selected SQLite core path does not require the Neo4j driver at runtime.

## Explicit exclusions
- Neo4j full contract parity is not required for E004.1G closure.
- Do not reopen backend selection, add embeddings/LLM summaries, or introduce E004.2 activation logic.
- Do not merge to `main`, close E004.1G, or start E004.2 without their separate governance gates.
