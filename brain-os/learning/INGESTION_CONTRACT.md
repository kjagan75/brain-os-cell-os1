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

The `InMemoryIngestionRepository` is a test adapter only. It demonstrates the repository contract but does not survive process restart. Production resumability requires a durable implementation of `getRun`, `saveRun`, `getRecord`, `saveRecord` and `quarantine`, with atomic writes and a transaction/outbox boundary spanning accepted-record markers and E004 classification. That durable adapter is deliberately deferred to the shared E004.1G SQLite integration milestone; this P2 slice must not pretend in-memory checkpoints are restart-safe.

E004.2B currently has no transaction or rollback API. If classification insertion partially succeeds, the pipeline quarantines the record; deterministic knowledge IDs make the partial state inspectable, but automatic rollback is not claimed. A later shared classification/persistence transaction adapter must close this gap before production ingestion.

## Safety and evidence rules

- No remote corpus is fetched automatically. Source registration is metadata only; import adapters are separate and must respect source licensing.
- A structurally valid record is not proof of linguistic truth.
- Only evidence-backed, explicitly approved claims become E004 `validated`; the existing E004 adapter otherwise leaves claims as hypotheses.
- Re-importing identical content is idempotent. Reusing a record ID with different content is a conflict and is quarantined.
- Tamil and English are initial fixtures only. The source schema accepts additional BCP-47 languages without new engines.

## Scope of this increment

Implemented: shared core orchestration contract, source registry, deterministic fingerprinting, bounded batch checkpoints, in-process resume, duplicate/conflict handling, provenance checks, quarantine, and adapter hand-off to E004.2B.

Not yet implemented: durable restart-safe checkpoints, external source downloaders, SQLite graph writes, transactional rollback, E002 text acquisition adapter, bilingual concept alignment, or translation composition. These remain later milestones and must be integrated into the single BRAIN-OS lifecycle.
