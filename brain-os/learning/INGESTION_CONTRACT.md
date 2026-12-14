# BRAIN-OS P2 — Shared ingestion capability

## Architectural placement

This module lives in the BRAIN-OS core. It is an orchestration capability, not a Tamil/English learner and not a translation engine. Language, robotics, environment and future domains can register source descriptors and supply domain adapters to the same ingestion lifecycle.

The orchestrator owns source registration, run identity, deterministic fingerprints, checkpoints, duplicate detection, quarantine and audit counters. A capability adapter validates/enriches domain records and maps claims into the shared E004.2B classification interface. The orchestrator does not interpret language or create a private knowledge graph.

## Runtime contract

1. Register a source with stable ID, source type, licence, locator, register and optional BCP-47 language allowlist.
2. Start ingestion with stable `runId`, `sourceId`, immutable record array and bounded batch size.
3. For each item, validate source/provenance alignment, compute a canonical SHA-256 fingerprint, and check prior accepted records.
4. Send new records through the registered capability adapter.
5. Insert resulting knowledge records into the shared E004 classification store.
6. Persist the accepted record marker and advance the checkpoint; invalid/conflicting items are quarantined with reason and original payload.
7. Resume using the same run ID and identical input. Reusing a run ID with changed input is rejected.

## Persistence and transaction boundary

Two repository adapters are provided:

- `InMemoryIngestionRepository` is a test adapter and does not survive process restart.
- `SqliteIngestionRepository` stores run checkpoints, accepted-record markers and quarantine entries in the same SQLite database as the E004.1P shared `knowledge_records` table. Accepted-record markers and their E004.2B knowledge rows are committed in one SQLite transaction. On restart, the pipeline restores accepted knowledge rows into the shared E004.2B classification interface before resuming the checkpoint.

The durable adapter therefore supports restart-safe ingestion progress and restoration of accepted E004 knowledge. It does not create a private language graph or a second knowledge store. The existing E004.1P `SqliteKnowledgeStore` can read the same persisted knowledge rows.

E004.2B itself remains an in-memory classification interface and has no transaction/rollback API. The SQLite repository makes the durable knowledge write and accepted marker atomic, then the pipeline updates the in-memory classification view. A process crash before that view is updated is recovered by hydration on the next run. This does not yet provide distributed multi-writer coordination for two simultaneous ingestion runs using the same record IDs; that remains a separate concurrency test and hardening task.

## Safety and evidence rules

- No remote corpus is fetched automatically. Source registration is metadata only; import adapters are separate and must respect source licensing.
- A structurally valid record is not proof of linguistic truth.
- Only evidence-backed, explicitly approved claims become E004 `validated`; the existing E004 adapter otherwise leaves claims as hypotheses.
- Re-importing identical content is idempotent. Reusing a record ID with different content is a conflict and is quarantined.
- Tamil and English are initial fixtures only. The source schema accepts additional BCP-47 languages without new engines.

## Scope of this increment

Implemented: shared core orchestration contract, source registry, deterministic fingerprinting, bounded batch checkpoints, in-process and SQLite-backed restart resume, duplicate/conflict handling, provenance checks, durable quarantine, atomic persistence of accepted-record markers with shared E004 knowledge rows, restoration into E004.2B, and capability adapter hand-off.

Not yet implemented: external source downloaders, distributed multi-writer ingestion coordination, E002 text acquisition adapter, bilingual concept alignment, autonomous general translation, or translation composition. These remain later milestones and must be integrated into the single BRAIN-OS lifecycle.
