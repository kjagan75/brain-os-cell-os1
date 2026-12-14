# E004.1 — Persistent Knowledge Store

## Objective
Provide a durable, integrity-checked store that preserves knowledge records across process and object restarts. This stage establishes storage mechanics only; classification, provenance graphs, retrieval strategies and contradiction handling belong to later E004 stages.

## Design
- Node.js 20+, built-in modules only.
- Versioned JSON snapshot with a SHA-256 integrity digest.
- Atomic persistence: write a unique temporary file, fsync it, then rename it over the store.
- Each record has a stable ID, non-empty content, creation timestamp and JSON metadata.
- Monotonically increasing store revision.
- Explicit corruption and unsupported-schema errors; never silently reset a damaged store.
- API: open, add, get, list, count, revision and close.

## Pre-registered validation
1. Add 100 records, construct a new store instance and verify all IDs and contents survive reload.
2. Verify each successful write increments revision exactly once.
3. Verify duplicate IDs and invalid/non-JSON metadata are rejected without changing stored data.
4. Tamper with the persisted snapshot and verify checksum failure is reported; do not overwrite or reset it.
5. Verify deterministic ordering and defensive copies from read APIs.
6. Run unit tests and benchmark, retain raw benchmark and evidence artifact.

## Acceptance
- All unit tests pass.
- 100/100 records survive fresh-instance reload with exact content and metadata.
- Revision and integrity checks pass.
- Corrupt or unsupported files fail closed.
- Evidence artifact contains checkpoint, raw benchmark, test summary and report.

## Non-goals
No knowledge categories, confidence scores, evidence provenance, semantic retrieval, merging, expiry, distributed concurrency or cross-machine synchronization yet. Those are later experiments.

## Limitations
A single-process local JSON store is a prototype. Atomic rename and fsync reduce partial-write risk but do not provide multi-process locking, database-level transactions, replication or guaranteed survival of every hardware/power failure scenario.
