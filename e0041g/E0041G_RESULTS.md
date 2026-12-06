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
