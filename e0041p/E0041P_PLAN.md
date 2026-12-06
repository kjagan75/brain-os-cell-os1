# E004.1P — Persistence Performance and Production Readiness

## Objective
Measure the accepted E004.1 JSON snapshot store under increasing, realistic local workloads, identify scaling bottlenecks, then compare a production-oriented persistence implementation against the baseline without weakening durability or integrity.

## Baseline under test
The unchanged E004.1 implementation at commit 2042a5f7521f421007237115ad903c0d70c3daab (branch documentation head 4db3cc1949b145e20d5d40e72daed6c1c755d7c4).

## Workload matrix
- 100, 500 and 1,000 records, each with content and structured metadata.
- Measure per-record write latency (p50/p95/max), total write time, file size, fresh-process-style close/reopen time, random point reads, full scan, RSS and heap.
- Verify exact record round-trip, revision, insertion order and checksum/corruption behavior.
- Record runtime and platform details. Do not extrapolate to production volumes without measurements.

## Suspected bottlenecks to validate
- Every append serializes, hashes, fsyncs and renames the entire growing snapshot: cumulative write amplification grows approximately quadratically with record count.
- Duplicate detection scans the entire in-memory record array for each insert.
- get() and list() scan/copy arrays; full list clones the entire dataset.
- Pretty-printed JSON increases bytes written.
- One write queue serializes all writers; no multi-process coordination.

## Production optimisation direction
Evaluate a transactional SQLite backend (WAL mode, indexed primary key, prepared statements, explicit transaction/batch writes, bounded query APIs) against the JSON baseline. Keep the existing JSON adapter for compatibility/migration if appropriate. SQLite durability settings must be explicit and benchmarked; do not silently weaken synchronous guarantees.

## Acceptance gates
1. Baseline workload completes and emits machine-readable metrics for all sizes.
2. Every run verifies exact persisted data and revision after reopen.
3. Optimised implementation passes the same behavioral contract and corruption/error tests.
4. Compare throughput, p50/p95 latency, storage size, reopen time and memory at each workload size.
5. Demonstrate concurrent access semantics; if multi-process writers are unsupported, document and enforce that limitation.
6. No data-loss, silent reset, or unverified durability trade-off.
7. CI uploads raw JSON and report; no merge to main.

## Non-goals
No semantic retrieval, classification, provenance, replication or distributed database design. Those remain separate concerns.
