# ADR-E005-001 — Append-only knowledge revision in the shared store

- **Status:** Accepted design; implementation in progress on `e005-2-append-only-revision-persistence`
- **Date:** 2026-12-08
- **Decision scope:** E005 knowledge revision lifecycle

## Context

E004.2B exposes immutable, explicitly classified knowledge records. E004.1P persists shared knowledge records and semantic relations in SQLite. The existing P2 ingestion lifecycle can add knowledge and restore it after restart, but it does not revise beliefs. There is no existing E005 revision API or atomic belief-head mechanism.

Mutating the old E004.2B record would violate its immutable/add-only contract. Creating a second E005 knowledge store would fragment memory and violate the BRAIN-OS single-core architecture.

## Decision proposed

Add an E005 revision repository backed by the same SQLite database file and existing `knowledge_records` table used by E004.1P.

Add two E005 tables:
- `knowledge_revision_events`: append-only revision decisions and their provenance.
- `knowledge_revision_heads`: current version pointer for each explicitly registered stable belief key.

A belief version is represented as an ordinary immutable E004.2B knowledge record with a new record ID. A transaction atomically inserts the new knowledge row, appends the revision event and advances the current head. Challenge/reaffirm/refute/context-split events can be recorded without manufacturing a new validated version.

Existing records enter this lifecycle only through an explicit bootstrap call that binds a caller-supplied stable belief key to the original record ID. Similarity of text is not sufficient to infer identity.

## Consequences

- Historical records are never silently overwritten or deleted.
- Current-belief retrieval resolves the E005 head; historical versions remain available for audit.
- E004.2B classification and E004.1P storage APIs remain backward compatible.
- E005 adds a small shared-store capability, not a second memory or domain engine.
- Schema migration, transaction atomicity, crash/restart recovery and ingestion compatibility must be tested before acceptance.

## Rejected alternatives

1. **Update the old E004.2B record in place:** rejected because the current API is immutable/add-only and this would erase revision history.
2. **Create an E005-only knowledge database:** rejected because it creates parallel memory and inconsistent retrieval.
3. **Use text similarity as an implicit belief identifier:** rejected because distinct claims and contexts may have similar wording.
4. **Treat a model-generated confidence score as validation:** rejected because confidence is not evidence and cannot bypass the shared evidence gate.

## Validation required before implementation acceptance

- Atomic rollback if any step in version/event/head persistence fails.
- Unique, append-only event IDs and monotonic version lineage.
- Restart/reopen returns identical history and current head.
- Concurrent revision attempts are serialized or rejected deterministically; no lost update.
- Old E004 and P2 ingestion behavior remains unchanged.
- Current retrieval never returns a superseded version as the active belief.
