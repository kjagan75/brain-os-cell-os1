# E004.1G.3 — Architecture decision and integration validation

## Status
**Decision record drafted; integration validation remains OPEN.** This document records the evidence-based provisional architecture direction. It does not approve a merge, claim production readiness, or close E004.1G.

- Branch: `e004-1g-fair-comparison`
- Baseline commit reviewed: `db28628e798176dbac1ae3a6cf0f014cc7892410`
- Latest branch workflow reviewed: [run #79](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47812196616) — all three jobs succeeded.
- Benchmark artifact: [16056412105](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47812196616/artifacts/16056412105)
- Validation artifact: [16056094527](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47812196616/artifacts/16056094527)

## 1. Decision

Adopt **SQLite as the provisional default persistence implementation for the current embedded, single-process BRAIN-OS knowledge-store profile**. Keep the graph-store contract backend-neutral and retain Neo4j as a supported graph-native candidate.

This is a scoped engineering decision, not a universal database ranking and not a final production sign-off.

### Evidence

The controlled fair-comparison run used deterministic sparse/dense fixtures at 1k and 10k nodes, one warm-up and five measured repetitions, equivalent node/edge transaction counts, reusable Neo4j sessions, and canonical result checks.

Median measurements (ms):

| Workload | SQLite write p50 | Neo4j write p50 | SQLite 6-hop p50 | Neo4j 6-hop p50 |
|---|---:|---:|---:|---:|
| 1k sparse | 37.8 | 503.9 | 1.09 | 4.71 |
| 1k dense | 37.3 | 559.9 | 33.85 | 52.41 |
| 10k sparse | 162.8 | 3,552.8 | 1.39 | 4.81 |
| 10k dense | 286.7 | 5,355.2 | 36.98 | 69.25 |

SQLite also had lower median point-read, 1-hop and 3-hop latency in all four measured workload conditions. Five measured trials are insufficient for a stable tail-latency claim; these results are specific to the GitHub-hosted Linux runner and the tested embedded-SQLite versus Bolt-service topology.

## 2. Why this is provisional

The E004.1G.2 contract defines canonical nested summaries, dependency-aware cache invalidation, revision-vector snapshot validation, rollback safety, and concurrency requirements.

The current green E004.1G workflow proves:
- adapter/transaction test job passed;
- controlled graph and summary-cache benchmark job passed;
- machine-readable validation-gate job passed;
- raw benchmark and validation artifacts were retained.

However, code-level test inspection shows the explicit abstraction adapter/cache contract tests exercise SQLite directly and use a controlled mock for one concurrent mutation scenario. The committed test suite does **not yet demonstrate the full abstraction/cache mutation and snapshot-consistency matrix against the real Neo4j adapter**. The workflow's green status must not be interpreted as proof of that missing parity.

## 3. Integration boundary

For the current BRAIN-OS integration profile:
- The public knowledge-graph interface must not expose Neo4j driver/session types or backend-specific query language.
- The SQLite adapter remains the default implementation for embedded local persistence.
- Neo4j remains an optional implementation behind the same contract; do not introduce a mandatory Neo4j service dependency into core BRAIN-OS.
- Summary/cache state is derived and disposable. The durable graph store is authoritative.
- Cache hits must validate the complete dependency revision vector. Mixed-revision summary builds must be discarded and retried a bounded number of times, then fail closed.
- Do not use TTL as a substitute for dependency invalidation.
- Do not introduce embeddings, LLM-generated summaries, E004.2 activation logic, or unrelated cognitive-engine changes in this gate.

## 4. Required validation before E004.1G closure

### A. Real Neo4j contract parity
Run the same abstraction/cache tests against both real adapters, including:
1. cold miss, warm hit and canonical equality;
2. nested summaries, deterministic ordering, bounds and truncation;
3. node update/delete and relationship create/update/delete;
4. graph attach/detach and child-graph attach/detach;
5. graph metadata update and ancestor revision propagation;
6. unrelated mutation preserving independent cached summaries;
7. invalid targets, cycle rejection and transaction rollback without revision advance;
8. concurrent mutation between content read and revision revalidation;
9. zero stale reads and bounded retry/fail-closed behavior.

### B. Benchmark integrity
- Preserve the existing source commits and artifacts as immutable historical evidence.
- Add equivalent summary/cache benchmark workloads for both real backends.
- Record raw per-trial samples, environment versions, exact fixture counts, transaction counts and memory metrics.
- Keep cold build, warm hit, mutation/invalidation and post-invalidation rebuild separate.
- Do not collapse correctness and performance into one aggregate score.

### C. Integration checks
- Add contract-level tests proving the BRAIN-OS knowledge layer can use the SQLite adapter without importing Neo4j modules.
- Verify restart/reopen persistence and cache reconstruction from durable graph state.
- Verify transaction rollback, concurrent writer behaviour and documented single-process/multi-process limits.
- Do not merge this experiment branch to `main`; no merge is authorised by this decision record.

## 5. Acceptance and next transition

E004.1G.3 can be accepted only after:
- real Neo4j and SQLite abstraction/cache parity tests pass;
- canonical summaries and dependency sets match;
- relevant mutations invalidate all dependent summaries and unrelated mutations preserve independent entries;
- stale-read count is zero under deterministic concurrency tests;
- rollback/no-op revision semantics pass;
- integration contract tests pass;
- fresh CI artifacts contain raw benchmark evidence and machine-readable validation.

After independent review of those results, record a final backend decision. Only then may E004.1G be considered for closure and E004.2A be proposed. No automatic transition is implied.

## Current conclusion

**SQLite is the evidence-supported provisional default for the current embedded workload. Neo4j remains a viable graph-native alternative, but its full E004.1G.2 abstraction/cache parity is not yet demonstrated by the committed tests. E004.1G.3 remains OPEN pending the validation above.**
