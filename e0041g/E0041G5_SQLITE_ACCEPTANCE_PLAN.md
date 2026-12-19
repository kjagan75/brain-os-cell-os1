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

## Execution record

- Added a SQLite-only CI suite and separated optional Neo4j research tests from the required core gate.
- Added real SQLite close/reopen persistence and disposable-cache reconstruction coverage.
- Added deterministic repeated-mutation testing proving bounded retries fail closed without publishing an inconsistent summary.
- CI run #323, commit `9ca33d936fe0c4a7e80b6ec2faddf64b12b0aba6`: SQLite core job passed **17 tests, 0 failures**. This confirms the new SQLite-only path ran without a Neo4j service. Optional comparative jobs were still running at the time of this record; their outcomes do not determine the core gate.
- Made `neo4j-driver` an optional dependency so the selected SQLite core path does not require the Neo4j driver at runtime.

## Explicit exclusions
- Neo4j full contract parity is not required for E004.1G closure.
- Do not reopen backend selection, add embeddings/LLM summaries, or introduce E004.2 activation logic.
- Do not merge to `main`, close E004.1G, or start E004.2 without their separate governance gates.
