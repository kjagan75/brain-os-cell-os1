# E004.1G.1 — Fair graph-backend comparison

## Status
Adapter and integration CI is green on commit `f7774db5a2b68362c44e0f0f2edce157511145f6` (GitHub Actions run #27). The fair benchmark has not yet been executed on the corrected implementation. No backend is selected and nothing is merged to `main`.

### Implementation progress
- [x] Reuse one Neo4j session per adapter instance and close it with the driver.
- [x] Make SQLite node and edge writes use configurable batches and one transaction per batch.
- [x] Align default node/edge batch sizes with Neo4j (500 nodes / 1,000 edges).
- [x] Report transaction counts from both adapters and assert parity in the benchmark harness.
- [x] Preserve created-at and metadata fields in SQLite node records to match Neo4j.
- [x] Expand both traversal adapters to a maximum depth of six.
- [x] Add unit tests for session lifecycle, transaction counts, record fields and six-hop bounds.
- [x] Add an isolated GitHub Actions workflow with a Neo4j service container.
- [x] Obtain a green CI run: run #27, job `adapter-tests`, 8 tests passed, 0 failed.
- [x] Add deterministic sparse/dense graph fixtures with degree and edge-type summaries.
- [x] Add 1-, 3- and 6-hop benchmark paths with canonical traversal-result parity checks.
- [x] Add one warm-up and at least five measured repetitions; benchmark enforces a minimum of five.
- [ ] Execute the benchmark on the corrected commit and retain raw samples/report.
- [ ] Implement abstraction-summary/cache invalidation tests.

The CI workflow runs `npm test` (Node's test runner); it does not execute the benchmark script. Therefore the green CI result validates the eight automated tests, not benchmark parity or performance.

## Research question
When transaction boundaries, batching, warm-up, session reuse and graph workloads are controlled, how do the Neo4j Community adapter and SQLite baseline compare for the knowledge-graph operations required by BRAIN-OS?

## Hypotheses
- H1: The initial benchmark overstates some Neo4j overhead because it creates a Bolt session per operation and uses non-equivalent write transaction boundaries.
- H2: SQLite may remain faster for embedded point reads and small writes, while Neo4j may offer better ergonomics or performance for relationship-heavy traversals.
- H3: A bounded abstraction-summary cache can reduce repeated high-level graph retrieval cost, provided invalidation is correct after any contributing graph mutation.

These are hypotheses, not expected outcomes.

## Fixed comparison rules
1. Keep the existing E004.1G Neo4j and E004.1P SQLite implementations as immutable baselines; changes go into a new comparison harness or adapter wrappers.
2. Use identical logical data, stable IDs, relationship types/properties, query result semantics and verification checks.
3. Match write transaction boundaries: same records per transaction and same number of transactions for both backends. Report transaction size and commit count.
4. Reuse one Neo4j driver and session for a benchmark trial; do not create a new session for every point read or traversal. Use SQLite prepared statements and equivalent connection lifetime.
5. Separate cold-start, warm-up and measured phases. Run at least five measured repetitions after one warm-up; report raw samples, median and p95. Do not mix server startup with operation latency.
6. Use deterministic seeds and report exact node/edge counts. Run each backend against a freshly reset dataset.
7. Run on the same GitHub-hosted runner and record Node.js, SQLite, Neo4j, OS, CPU and memory details available from the runner. Results are environment-specific, not production SLAs.

## Workloads
- Scale: 1,000 and 10,000 nodes, with a sparse baseline and a denser cross-domain graph. The generator must record the exact degree distribution and edge-type counts.
- Writes: create nodes and relationships in identical batches; separately measure update and delete batches.
- Point retrieval: stable-ID lookup and indexed property lookup.
- Traversal: 1, 3 and 6 hops; bounded result sizes; include sparse and dense cross-domain paths.
- Abstraction: construct and retrieve bounded summaries for nested graph/subgraph structures. Measure summary build cost and retrieval cost separately.
- Cache: measure cold miss, warm hit, and invalidation/rebuild after mutation of a contributing node or relationship. A stale summary must never be returned after a relevant mutation.
- Correctness: compare canonicalized results from both stores for every workload, including relationship properties and provenance fields.

## Pre-registered metrics
- Write/update/delete throughput and per-batch latency.
- Point-read and traversal latency (median and p95).
- Abstraction build/retrieval latency.
- Cache hit rate, invalidation latency and stale-read count.
- Peak Node process RSS/heap; Neo4j service-container memory where available.
- Exact result parity, node/edge counts, and all test outcomes.
- Setup/connection time reported separately from steady-state operation time.

## Acceptance criteria
1. Both backends pass the same contract tests for stable IDs, typed relationships, properties, bounded traversal, nested graph containment, invalid input and cleanup.
2. All generated datasets have exact expected node and relationship counts; canonical query results match across backends.
3. Transaction sizes and commit counts are identical for comparable write workloads.
4. Every benchmark includes one warm-up and at least five measured repetitions, with raw per-trial output retained.
5. Abstraction-cache tests prove correct cold miss, warm hit and invalidation; stale-read count must be zero.
6. No benchmark or test silently skips an operation or suppresses an error.
7. Report trade-offs by workload. Do not declare a universal winner from a single aggregate score; make a backend recommendation only if evidence supports the intended deployment profile.

## Explicit non-goals
- No production deployment, distributed clustering, cloud-hosted database or employer code.
- No semantic embedding/vector search or LLM-generated summaries.
- No E004.2 classification implementation.
- No merge to `main` until the experiment is complete, independently reviewed and explicitly accepted.

## Execution sequence
1. Audit current adapters and identify any semantic differences before modifying the harness.
2. Implement equivalent transaction and connection/session handling.
3. Add sparse/dense deterministic graph generators and query workloads.
4. Add abstraction summary and cache invalidation tests.
5. Run contract tests, then benchmark; preserve raw evidence and report limitations.
6. Review evidence and decide whether Neo4j, SQLite or a backend-neutral dual option best fits the measured requirements.

## Source baseline
- Existing graph prototype branch: `e004-1g-neo4j-graph-architecture`
- Existing Neo4j feasibility evidence: workflow [47627437132](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47627437132), artifact `15978387195`.
- Fair-comparison adapter CI: [run #27](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47685636979), 8 passed / 0 failed.
