# E004.1G — Results and review

## Status
**Technical feasibility gate: complete. Backend-selection decision: inconclusive.**

- Branch: `e004-1g-neo4j-graph-architecture`
- Final source commit for the reviewed run: `b25f60aa6a417df22cc6ccfc618d253dd5e30d3e`
- Workflow: [47627437132](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47627437132) — completed/success.
- Evidence artifact: `15978387195`, retained until 2027-03-06.
- Neo4j image: `neo4j:5.26-community`
- Runtime: Node.js 20.20.2, GitHub-hosted Ubuntu x64.

## Functional validation
- Neo4j Community started successfully as a GitHub Actions service container.
- 2/2 Node test assertions passed.
- Verified stable-ID node creation and retrieval, metadata round trip, typed relationship properties, bounded one-to-three-hop traversal, graph nodes, nested graph containment, invalid input rejection and cleanup.
- Benchmark verified exact counts at both sizes: 1,000 nodes / 3,000 relationships and 10,000 nodes / 30,000 relationships.
- Codespaces devcontainer and local Docker Compose configuration are present in the branch; interactive Codespaces launch was not exercised in this CI run.

## Benchmark results

| Nodes / edges | Backend | Write ms | Traversal p50 / p95 ms | Point read p50 / p95 ms |
|---|---|---:|---:|---:|
| 1,000 / 3,000 | Neo4j | 1,006.247 | 6.171 / 12.664 | 2.690 / 4.821 |
| 1,000 / 3,000 | SQLite | 10.027 | 0.226 / 0.315 | 0.049 / 0.080 |
| 10,000 / 30,000 | Neo4j | 3,867.147 | 2.990 / 7.544 | 1.601 / 3.197 |
| 10,000 / 30,000 | SQLite | 119.131 | 0.147 / 0.246 | 0.039 / 0.059 |

The Node process reported RSS 121,196,544 bytes and heap used 35,123,960 bytes. This is the benchmark process only, not the Neo4j server container's memory.

## Interpretation and caveats
1. In this specific GitHub-hosted Docker topology and workload, SQLite was faster for writes, point reads and the tested three-hop traversal.
2. The write comparison is not transaction-equivalent: Neo4j writes use 500-node and 1,000-edge batches across multiple Bolt transactions; the SQLite baseline writes the full dataset in one embedded transaction.
3. Neo4j queries use a new session per operation and communicate over Bolt to a separate service container; SQLite queries run in-process. The measurements therefore include topology and driver overhead, not just database-engine execution time.
4. The graph is deliberately simple (three outgoing edges per node) and traversal is limited to three hops. It does not yet test dense cross-domain graphs, abstraction summaries, provenance chains, cache effectiveness, or deep multi-hop retrieval.
5. These measurements do not establish that Neo4j is intrinsically slower or that SQLite is the final correct architecture. They show that a graph database should not be selected on analogy with a biological brain alone.

## Recommendation
- Keep the E004.1P SQLite implementation intact as the measured fast embedded persistence baseline.
- Keep Neo4j as a viable graph-native architecture candidate; its value is relationship modelling, graph traversal ergonomics and hierarchical graph representation, not a demonstrated speed advantage in this test.
- Before choosing a primary backend, run a follow-up fair-comparison gate: equivalent transaction batching, reusable Neo4j sessions, warm-up and repeated trials, deeper and denser cross-domain traversal, plus abstraction and cache invalidation workloads.
- Do not merge to `main`; do not start E004.2 until the user approves the next step.

## Scope boundary
This establishes that Neo4j Community can run in GitHub Actions and that the Node.js graph adapter supports the tested graph operations. It does not establish production readiness, Codespaces persistent-storage durability, backup/restore policy, Windows performance, or general intelligence.


---

## E004.1G.1 fair-comparison follow-up (2026-12-06)

A follow-up fair-comparison workflow was added on branch `e004-1g-fair-comparison`.

- Source commit for benchmark workflow: `175943fc7c2937ad28dc916e3fa47079142ed71f`.
- Workflow [run #29](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47686514872): benchmark and adapter-test jobs both completed successfully.
- Raw trial output and human-readable report: [artifact 16003476243](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47686514872/artifacts/16003476243).
- Workloads: 1k and 10k nodes; sparse and dense fixtures; one warm-up plus five measured repetitions; 1-, 3- and 6-hop traversal; 200 point reads per trial.
- Correctness checks: exact node/relationship counts, write transaction-count parity, point-read parity and canonical traversal-result parity.

### Follow-up median results

| Workload | SQLite write p50 ms | Neo4j write p50 ms | SQLite 6-hop p50 ms | Neo4j 6-hop p50 ms |
|---|---:|---:|---:|---:|
| 1k sparse | 37.8 | 503.9 | 1.09 | 4.71 |
| 1k dense | 37.3 | 559.9 | 33.85 | 52.41 |
| 10k sparse | 162.8 | 3,552.8 | 1.39 | 4.81 |
| 10k dense | 286.7 | 5,355.2 | 36.98 | 69.25 |

SQLite also had lower median point-read, 1-hop and 3-hop latency in all four workload conditions in this run.

### Interpretation

This is a more controlled comparison than the original feasibility run because it reuses a Neo4j session, aligns node/edge batch transaction counts, uses the same deterministic graph fixtures, and checks result parity. It still measures an embedded SQLite database against a Neo4j service container over Bolt on a GitHub-hosted runner. The five measured repetitions make p95 estimates coarse. These results therefore support a provisional SQLite baseline for this tested embedded workload, but do not prove that SQLite is universally better or that Neo4j's graph-native modelling is unnecessary.

### Remaining closure gates

1. Implement identical bounded abstraction-summary construction/retrieval contracts for Neo4j and SQLite.
2. Track which nodes and relationships contribute to each summary.
3. Invalidate affected summaries after any contributing-node or contributing-relationship mutation.
4. Test cold miss, warm hit, rebuild, unrelated mutation, relevant mutation, deletion and stale-read prevention.
5. Add those tests to CI and benchmark summary build/retrieval/invalidation separately.

**No final backend selection, E004.2 implementation, or merge to `main` is authorised by this results update.**
