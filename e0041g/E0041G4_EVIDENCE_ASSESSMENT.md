# E004.1G.4 — Benchmark and integration evidence assessment

## Status

**Evidence assessment recorded; E004.1G remains OPEN. No merge or E004.2 transition is authorised.**

- Branch: `e004-1g-fair-comparison`
- Assessed commit: `cc6bd8d557cb8d79a8abf88d32a5cf6d2f2701f3`
- Workflow: [run #49775141955](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49775141955)
- Existing decision record: [E004.1G.3](E0041G3_ARCHITECTURE_DECISION.md)

## 1. CI evidence

Run #49775141955 completed successfully on the assessed commit.

| Job | Result | Evidence |
|---|---|---|
| benchmark | success | Controlled graph benchmark completed and raw benchmark evidence retained |
| adapter-tests | success | 24 tests passed, 0 failed, 0 skipped |
| E004.1G validation gate | success | Machine-readable gate artifact reports `passed: true` |

The adapter test log includes real Neo4j service tests for graph operations, edge/membership/metadata mutation invalidation, unrelated-mutation cache preservation, and a real concurrent mutation during summary construction. The suite also includes SQLite tests and controlled adapter/cache tests. This is stronger evidence than the E004.1G.3 narrative currently describes, but it is not the complete acceptance matrix below.

Artifacts:
- [Benchmark artifact ZIP](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49775141955/artifacts/16987676347)
- [Validation gate artifact ZIP](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49775141955/artifacts/16988000944)

## 2. Fair graph benchmark — measured evidence

The retained `REPORT.md` and `benchmark.json` identify Node v20.20.2, Linux x64, Neo4j 5.26 Community, one warm-up, five measured repetitions, and deterministic sparse/dense fixtures at 1,000 and 10,000 nodes. Write transaction parity is reported true for all four fixture conditions.

Median/p95 milliseconds from the retained report:

| Nodes | Density | Metric | SQLite p50 / p95 | Neo4j p50 / p95 |
|---:|---|---|---:|---:|
| 1,000 | sparse | write | 93.267 / 136.825 | 1,066.867 / 1,785.281 |
| 1,000 | dense | write | 163.190 / 205.062 | 1,217.728 / 1,423.643 |
| 10,000 | sparse | write | 911.817 / 1,322.348 | 7,675.630 / 7,730.551 |
| 10,000 | dense | write | 1,855.712 / 2,161.858 | 13,058.822 / 15,246.229 |

SQLite has lower point-read and 1-/3-hop medians in each fixture. For 6-hop traversal, SQLite is faster in sparse fixtures; the dense fixtures are much closer (1,000: 45.491 vs 66.862 ms; 10,000: 46.787 vs 83.367 ms). These results support only a workload- and topology-specific provisional preference. They do not establish universal database superiority or production SLAs.

## 3. Summary/cache benchmark

The retained `SUMMARY_CACHE_REPORT.md` and `summary-cache-benchmark.json` report five trials, one warm-up, and a fixture of 250 nodes, 245 edges and six graphs in the JSON.

| Metric (ms) | SQLite p50 / p95 | Neo4j p50 / p95 |
|---|---:|---:|
| Cold build | 6.641 / 9.593 | 40.484 / 58.897 |
| Warm hit | 0.960 / 4.368 | 2.643 / 7.882 |
| Mutation | 0.666 / 0.700 | 2.788 / 3.748 |
| Rebuild after mutation | 5.298 / 5.982 | 44.641 / 59.709 |
| Warm hit after rebuild | 0.845 / 0.854 | 2.388 / 3.418 |

Both backends report zero stale reads in these five benchmark trials, and canonical summary equality is checked before and after the benchmark's node mutation. This is useful smoke/benchmark evidence, not proof of zero stale reads under all concurrency schedules.

## 4. Evidence inconsistencies to correct

1. The E004.1G.3 decision record's graph benchmark table does not match the retained artifact report. For example, its 1k sparse write p50 values are 37.8 ms (SQLite) and 503.9 ms (Neo4j), while the artifact report says 93.267 ms and 1,066.867 ms. Reconcile the table against the raw JSON and identify the correct source run before relying on those figures.
2. The summary/cache report says 249 edges, while `summary-cache-benchmark.json` records 245 edges. Correct the fixture description or explain the discrepancy.
3. The machine-readable validation artifact contains only milestone, commit, three success labels and `passed: true`; it does not encode the detailed acceptance matrix or prove each requirement independently.

These are evidence/documentation integrity findings, not claims that the benchmark job failed.

## 5. Test coverage assessment

### Demonstrated by current test logs/source

- Real Neo4j and SQLite graph operations and canonical summary equality on a basic graph-of-graphs fixture.
- Real Neo4j ancestor revision propagation for graph metadata, edge update/delete, node deletion and membership detach.
- Unrelated Neo4j mutation preserving a cached root summary.
- A real Neo4j concurrent mutation during summary construction causes one bounded retry and returns the post-mutation content with zero stale reads.
- Invalid edge endpoint and containment-cycle attempts reject without advancing the tested root revision.
- SQLite cache invalidation, unrelated-summary preservation, rollback and a concurrent mixed-revision retry.
- Adapter session reuse and equal node/edge transaction counts.

### Still required before E004.1G acceptance

1. Run one shared, parameterized contract suite against both real backends, not separate partial suites or mocks, covering canonical summaries/dependencies, deterministic ordering, nested bounds/truncation, node and relationship create/update/delete, graph and child-graph attach/detach, graph metadata and ancestor propagation, unrelated mutations, no-op revision semantics, invalid targets, cycle rejection and transaction rollback.
2. Exercise real Neo4j and SQLite cache fail-closed behaviour when every permitted build attempt races with mutation; verify the cache never publishes a mixed snapshot.
3. Verify restart/reopen durability and cache reconstruction solely from the durable graph store.
4. Verify the core BRAIN-OS integration can select SQLite without importing or requiring Neo4j driver/service modules.
5. Define and test supported concurrency/process boundaries, including writer contention and the single-session Neo4j adapter contract.
6. Expand benchmark repetitions and preserve raw per-trial samples plus environment, fixture, transaction and memory metadata. Keep cold build, warm hit, mutation/invalidation and rebuild distinct.

## 6. Next action

**E004.1G.5 — SQLite acceptance and evidence-integrity closure work.** Keep SQLite as the selected core backend. Reconcile historical benchmark numbers and fixture counts against raw artifacts, then complete the SQLite contract matrix, deterministic fail-closed race tests, restart/reopen durability, cache reconstruction, core integration boundary and documented concurrency limits. Increase SQLite benchmark repetitions and retain machine-readable evidence. Neo4j parity is optional and non-blocking. Obtain independent review after fresh CI.

Do not merge this branch, close E004.1G, or start E004.2 based on the current green workflow alone.
