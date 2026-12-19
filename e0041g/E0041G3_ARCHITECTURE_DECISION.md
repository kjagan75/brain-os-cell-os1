# E004.1G.3 — Architecture decision and integration validation

## Status
**SQLite backend decision recorded; integration validation remains OPEN.** SQLite is the selected BRAIN-OS knowledge-store backend for the current embedded/local profile. This does not approve a merge, claim production readiness, or close E004.1G.

- Branch: `e004-1g-fair-comparison`
- Baseline commit reviewed: `db28628e798176dbac1ae3a6cf0f014cc7892410`
- Latest branch workflow reviewed: [run #79](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47812196616) — all three jobs succeeded.
- Benchmark artifact: [16056412105](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47812196616/artifacts/16056412105)
- Validation artifact: [16056094527](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47812196616/artifacts/16056094527)

## 1. Decision

Adopt **SQLite as the selected persistence implementation for the current embedded/local BRAIN-OS knowledge-store profile**. Keep the public graph-store contract backend-neutral. Neo4j is retained as an optional comparative/research adapter only; it is not a core runtime dependency and does not have to pass parity tests for E004.1G closure.

This is a scoped engineering decision, not a universal database ranking or final production sign-off. Reopening backend selection requires a separately authorised architecture decision.

### Evidence

The controlled fair-comparison run used deterministic sparse/dense fixtures at 1k and 10k nodes, one warm-up and five measured repetitions, equivalent node/edge transaction counts, reusable Neo4j sessions, and canonical result checks.

Legacy median measurements (ms) — retained for audit only. These values do not match the later E004.1G.4 run #49775141955, and the linked earlier run #47812196616 does not reproduce this table either. Their precise source run/provenance is not established; treat these figures as unverified and superseded, not as decision evidence. The SQLite backend decision is now locked for this milestone.

| Workload | SQLite write p50 | Neo4j write p50 | SQLite 6-hop p50 | Neo4j 6-hop p50 |
|---|---:|---:|---:|---:|
| 1k sparse | 37.8 | 503.9 | 1.09 | 4.71 |
| 1k dense | 37.3 | 559.9 | 33.85 | 52.41 |
| 10k sparse | 162.8 | 3,552.8 | 1.39 | 4.81 |
| 10k dense | 286.7 | 5,355.2 | 36.98 | 69.25 |

SQLite also had lower median point-read, 1-hop and 3-hop latency in all four measured workload conditions. Five measured trials are insufficient for a stable tail-latency claim; these results are specific to the GitHub-hosted Linux runner and the tested embedded-SQLite versus Bolt-service topology.

## 2. Validation status and remaining limitations

The E004.1G.2 contract defines canonical nested summaries, dependency-aware cache invalidation, revision-vector snapshot validation, rollback safety, and concurrency requirements.

The current green E004.1G workflow proves:
- adapter/transaction test job passed;
- controlled graph and summary-cache benchmark job passed;
- machine-readable validation-gate job passed;
- raw benchmark and validation artifacts were retained.

The committed evidence still does **not** prove the complete SQLite acceptance matrix: restart/reopen durability, deterministic fail-closed behaviour under repeated mutation races, complete rollback/no-op revision semantics, supported writer/process boundaries, and core integration without Neo4j imports remain to be verified. The green workflow must not be treated as closure evidence.

## 3. Integration boundary

For the current BRAIN-OS integration profile:
- The public knowledge-graph interface must not expose Neo4j driver/session types or backend-specific query language.
- SQLite is the only selected core persistence implementation for this milestone.
- Neo4j comparison code and its optional service remain outside the core runtime path; core install, startup and tests must not import or require Neo4j driver/service modules.
- Summary/cache state is derived and disposable. The durable graph store is authoritative.
- Cache hits must validate the complete dependency revision vector. Mixed-revision summary builds must be discarded and retried a bounded number of times, then fail closed.
- Do not use TTL as a substitute for dependency invalidation.
- Do not introduce embeddings, LLM-generated summaries, E004.2 activation logic, or unrelated cognitive-engine changes in this gate.

## 4. Required validation before E004.1G closure

### A. SQLite contract completeness
Run the complete abstraction/cache contract against the selected real SQLite adapter, including:
1. cold miss, warm hit and canonical equality;
2. nested summaries, deterministic ordering, bounds and truncation;
3. node update/delete and relationship create/update/delete;
4. graph attach/detach and child-graph attach/detach;
5. graph metadata update and ancestor revision propagation;
6. unrelated mutation preserving independent cached summaries;
7. invalid targets, cycle rejection and transaction rollback without revision advance;
8. concurrent mutation between content read and revision revalidation;
9. zero stale reads and bounded retry/fail-closed behavior.

### B. Benchmark and evidence integrity
- Preserve the existing source commits and artifacts as immutable historical evidence.
- Reconcile historical report numbers and fixture counts against their raw artifacts; label any irreconcilable source ambiguity instead of silently replacing data.
- Extend SQLite benchmark repetitions and preserve raw per-trial samples.
- Record raw per-trial samples, environment versions, exact fixture counts, transaction counts and memory metrics.
- Keep cold build, warm hit, mutation/invalidation and post-invalidation rebuild separate.
- Do not collapse correctness and performance into one aggregate score. Neo4j comparison remains optional and non-blocking.

### C. Integration checks
- Add contract-level tests proving the BRAIN-OS knowledge layer uses SQLite without importing or requiring Neo4j modules.
- Verify restart/reopen persistence and cache reconstruction from durable SQLite state.
- Verify transaction rollback, concurrent writer behaviour and explicitly documented single-process/multi-process limits.
- Do not merge this experiment branch to `main`; no merge is authorised by this decision record.

## 5. Acceptance and next transition

E004.1G.3 can be accepted only after:
- the complete selected SQLite abstraction/cache contract passes;
- canonical summaries and dependency sets match;
- relevant mutations invalidate all dependent summaries and unrelated mutations preserve independent entries;
- stale-read count is zero under deterministic concurrency tests;
- rollback/no-op revision semantics pass;
- integration contract tests pass;
- fresh CI artifacts contain raw benchmark evidence and machine-readable validation.

After independent review of those results, E004.1G may be considered for closure. E004.2A must be proposed separately; no automatic transition is implied.

## Current conclusion

**SQLite is the selected BRAIN-OS persistence backend for this milestone. Neo4j remains optional comparative research and its full abstraction/cache parity is not a closure gate. E004.1G remains OPEN pending the SQLite-specific validation above.**
