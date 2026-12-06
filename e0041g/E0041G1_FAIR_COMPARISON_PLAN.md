# E004.1G.1 — Fair graph-backend comparison

## Status (2026-12-06)
**Adapter CI and benchmark execution: complete. Abstraction-summary/cache validation: outstanding. Backend-selection decision: provisional, not final.**

- Branch: `e004-1g-fair-comparison`
- Current branch head before this documentation update: `175943fc7c2937ad28dc916e3fa47079142ed71f`
- Adapter CI: [run #27](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47685636979) — 8 passed / 0 failed.
- Fair benchmark + adapter CI: [run #29](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47686514872) — benchmark and adapter jobs passed.
- Raw benchmark artifact: [run #29 artifact](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47686514872/artifacts/16003476243).
- No merge to `main`.

### Implementation progress
- [x] Reuse one Neo4j session per adapter instance and close it with the driver.
- [x] Make SQLite node and edge writes use configurable batches and one transaction per batch.
- [x] Align default node/edge batch sizes with Neo4j (500 nodes / 1,000 edges).
- [x] Report transaction counts from both adapters and assert parity in the benchmark harness.
- [x] Preserve created-at and metadata fields in SQLite node records to match Neo4j.
- [x] Expand both traversal adapters to a maximum depth of six.
- [x] Add unit tests for session lifecycle, transaction counts, record fields and six-hop bounds.
- [x] Add an isolated GitHub Actions workflow with a Neo4j service container.
- [x] Obtain green adapter CI: 8 tests passed, 0 failed.
- [x] Add deterministic sparse/dense graph fixtures with degree and edge-type summaries.
- [x] Add 1-, 3- and 6-hop benchmark paths with canonical traversal-result parity checks.
- [x] Add one warm-up and five measured repetitions; benchmark enforces a minimum of five.
- [x] Execute the benchmark on the corrected implementation and retain raw samples/report as a workflow artifact.
- [ ] Implement abstraction-summary construction and correctness tests for both graph stores.
- [ ] Implement cache dependency tracking and invalidation after contributing-node or relationship mutations.
- [ ] Prove stale summaries are never returned; add these checks to CI.
- [ ] Update final backend comparison after abstraction/cache measurements and review the evidence.

## Benchmark outcome (run #29)
Median write latency and six-hop traversal latency, milliseconds:

| Workload | SQLite write p50 | Neo4j write p50 | SQLite 6-hop p50 | Neo4j 6-hop p50 |
|---|---:|---:|---:|---:|
| 1k sparse | 37.8 | 503.9 | 1.09 | 4.71 |
| 1k dense | 37.3 | 559.9 | 33.85 | 52.41 |
| 10k sparse | 162.8 | 3,552.8 | 1.39 | 4.81 |
| 10k dense | 286.7 | 5,355.2 | 36.98 | 69.25 |

SQLite also had lower median point-read, one-hop and three-hop latency in all four workload conditions in this run. The benchmark includes one warm-up and five measured repetitions, so p95 based on five trial-level observations is coarse and should not be treated as a stable tail-latency estimate. The workflow runner and Docker topology are not representative of all deployment environments. These results are evidence for this specific prototype workload, not a universal database ranking.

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
- No E004.2 activation-engine implementation until the E004.1G validation gates are complete and reviewed.
- No merge to `main` until the experiment is complete, independently reviewed and explicitly accepted.

## Execution sequence
1. Audit current adapters and identify semantic differences before modifying the harness.
2. Implement equivalent transaction and connection/session handling.
3. Add sparse/dense deterministic graph generators and query workloads.
4. Execute and retain the fair benchmark (completed in run #29).
5. Implement abstraction-summary and cache invalidation contracts for both stores.
6. Add mutation, stale-data and parity tests to CI; benchmark summary build/retrieval and invalidation.
7. Review evidence and decide whether Neo4j, SQLite or a backend-neutral dual option best fits the measured requirements.
8. Only after E004.1G closure, begin E004.2A: define neuron/synapse state and the deterministic parallel-wave activation contract.

## Source baseline
- Existing graph prototype branch: `e004-1g-neo4j-graph-architecture`
- Existing Neo4j feasibility evidence: workflow [47627437132](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47627437132), artifact `15978387195`.
- Fair-comparison adapter CI: [run #27](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47685636979), 8 passed / 0 failed.
- Fair-comparison benchmark: [run #29](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47686514872), benchmark and adapter jobs passed; raw artifact [16003476243](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47686514872/artifacts/16003476243).


## Long-term product direction: humanoid robotics

The wider BRAIN-OS target is now a cognitive architecture for future humanoid robots. This does not change the immediate E004.1G exit criteria or authorise skipping its validation gates. E004.2 remains the next cognitive-engine milestone after E004.1G closure.

The humanoid architecture separates:
- BRAIN-OS cognition (perception, memory, parallel/cascading activation, reasoning, learning and task planning);
- replaceable specialist perception and robotics skills;
- a robotics middleware interface (ROS 2 is the initial candidate);
- independent real-time motor control and safety systems; and
- the physical robot, sensors and actuators.

Development must proceed from deterministic software tests to simulated tasks, then supervised hardware-in-the-loop tests. The safety controller must always be able to veto or stop cognitive action requests. The detailed architecture, work packages E004.2–E012, interface principles and acceptance gates are documented in [HUMANOID_BRAIN_OS_ARCHITECTURE.md](../architecture/HUMANOID_BRAIN_OS_ARCHITECTURE.md).

Humanoid robotics is the primary target application for the cognitive core. Other domains such as weather and space research remain possible specialist-engine integrations. No humanoid capability is claimed until it is implemented and demonstrated against repeatable benchmarks.
