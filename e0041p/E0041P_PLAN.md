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


## Baseline findings (GitHub Actions, Node 20.20.2, Ubuntu x64)
The original JSON snapshot implementation passed exact round-trip checks but showed declining throughput:
- 100 records: 134.2 ms total, 745 writes/s, p95 1.77 ms.
- 500 records: 1,231.8 ms total, 406 writes/s, p95 3.79 ms.
- 1,000 records: 3,376.0 ms total, 296 writes/s, p95 5.33 ms.
This is consistent with rewriting, hashing and fsyncing the entire growing snapshot for every append.

## SQLite candidate implementation
Added `e0041p/src/sqlite-knowledge-store.mjs` using pinned `better-sqlite3@11.10.0`.
- WAL journal mode; synchronous=FULL; foreign keys on; 5-second busy timeout.
- Indexed unique record IDs; transactional revision counter.
- Atomic batch insertion through one SQLite transaction.
- Indexed point lookup; full-list compatibility plus cursor-based `listPage`.
- Startup PRAGMA quick_check; schema version guard; no silent reset.
- Existing JSON store remains unchanged as the baseline and compatibility format.

## SQLite benchmark (same GitHub Actions runner)
All exact round-trip and revision checks passed:
| Records | SQLite batch write | Batch throughput | Sequential SQLite writes |
|---:|---:|---:|---:|
| 100 | 2.42 ms | 41,337/s | 50.42 ms |
| 500 | 4.42 ms | 113,167/s | 196.93 ms |
| 1,000 | 6.38 ms | 156,714/s | 330.71 ms |
| 10,000 | 81.01 ms | 123,447/s | Not run |

Sequential comparison against JSON baseline:
- 100 records: 134.2 ms JSON vs 50.4 ms SQLite (2.7x faster).
- 500 records: 1,231.8 ms JSON vs 196.9 ms SQLite (6.3x faster).
- 1,000 records: 3,376.0 ms JSON vs 330.7 ms SQLite (10.2x faster).
Batch numbers are not directly comparable to the per-record JSON writes; sequential numbers are the fairer comparison.
At 10,000 records, SQLite batch write took 81 ms; this is a synthetic local-runner result, not a production SLA.

## Validation
- SQLite unit tests cover restart round-trip, revision, duplicate/invalid writes, atomic batch rollback, indexed lookup, cursor pagination and two connections.
- CI installs the pinned dependency, runs tests, benchmarks 100/500/1,000/10,000 records and uploads raw evidence.
- The accepted E004.1 JSON implementation and its original branch were not modified.
- Work remains isolated on `e004-1p-persistence-performance`; no merge to main.

## Production caveats / next gates
This is a strong local embedded-store candidate, not yet a production deployment sign-off:
- Add explicit JSON snapshot-to-SQLite migration with checksum validation, backup and rollback.
- Test process termination/restart and WAL recovery, plus disk-full and permission failures.
- Test true multi-process writer contention and lock timeout behavior (the current two-connection test is same-process).
- Add bounded query APIs and retention/backup/restore policy; avoid unbounded full-list reads in production.
- Verify performance on the intended Windows/Windows 365 storage and filesystem; these measurements are Linux hosted-runner results.
- Keep synchronous=FULL as the default until durability requirements explicitly justify another setting.


## Recovery and migration validation (E004.1P continuation)
- Added checksum-verified JSON snapshot migration to SQLite in `e0041p/src/migrate-json-snapshot.mjs`.
- Migration refuses an existing target, validates source envelope/hash/schema/records, optionally makes a non-overwriting byte-for-byte backup, imports in bounded 500-record transactions, verifies revision/count, closes/reopens and compares all imported records. On target-side failure it removes the incomplete SQLite target and WAL/SHM sidecars; source remains untouched.
- Added tests for exact migration, source/backup preservation, checksum tampering, existing-target refusal, abrupt child-process exit after committed transactions, and two independent writer processes.
- The migration currently requires JSON revision == record count, matching the current E004.1 append-only store contract. Any future deletion/update semantics will require a revised migration mapping.
- Pending: inspect CI results for this continuation; then run disk-full/permission fault injection and Windows filesystem validation before production sign-off.
