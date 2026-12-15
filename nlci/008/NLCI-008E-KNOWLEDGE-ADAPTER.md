# NLCI-008E — Read-only E004.2B / E004.1P Knowledge Adapter

**Status:** Implementation candidate; awaiting CI and review  
**Scope:** NLCI-owned adapter, tests, documentation and CI only. No changes to E004.2B/E004.1P, knowledge data, BRAIN-OS milestones, or NLCI-001..007 contracts.

## 1. Purpose

Expose a single NLCI read boundary over either authoritative source:

- E004.2B `KnowledgeClassification` (in-memory classification model).
- E004.1P `SqliteKnowledgeStore` (durable SQLite store).

The adapter is a projection, not a second store. It has no create, update, delete, review, or status-promotion methods.

## 2. Public API

`KnowledgeReadAdapter` accepts exactly one constructor source:

- `new KnowledgeReadAdapter({ classification, maxPageSize? })`
- `new KnowledgeReadAdapter({ store, maxPageSize? })`

Read methods:

- `getKnowledgeRecord(recordId)` → normalized immutable record or `null`.
- `listKnowledgeRecords({ limit?, cursor? })` → `{ records, nextCursor, revision }`.
- `listKnowledgeRelations({ recordId?, limit?, cursor? })` → `{ relations, nextCursor, revision }`.
- `getKnowledgeRevision()` → opaque source revision token.

Default page size is 100; maximum configurable page size is 500. Cursors are opaque, versioned and bound to the revision that issued them. Reusing a cursor after the source revision changes raises `stale_snapshot`.

## 3. Mapping rules

### E004.2B

Use the existing classification read methods and preserve:

- ID, content, kind and epistemic status;
- confidence numeric value without reinterpreting it;
- tags, provenance and evidence reference IDs;
- relation endpoints, type, status, confidence, provenance and evidence references.

E004.2B exposes no native revision counter. The adapter derives an opaque SHA-256 snapshot token from its deterministic classification snapshot. This is a change detector, not a database transaction ID.

### E004.1P

E004.1P stores `id`, `content`, `createdAt` and arbitrary `metadata`. The adapter requires metadata fields `kind`, `status`, `confidence`, `provenance` and `evidenceRefs`; `tags` is optional and defaults to an empty list. Missing or malformed classification metadata is rejected as `invalid_contract`, never guessed.

Optional `confidenceMeaning` and `updatedAt` are preserved when supplied. If confidence meaning is absent, the adapter does not invent one. It preserves the full source metadata in `sourceMetadata`.

Record pages use E004.1P's existing keyset `listPage` API and sequence cursor. The store revision is captured before and after each page; a changed revision returns `stale_snapshot`. Continuation cursors are bound to that revision.

## 4. Bounded-read qualification

Record reads from E004.1P are database-paged. E004.2B currently exposes only whole in-memory lists/snapshots, so its adapter bounds returned pages but must materialize the in-memory source snapshot to calculate a stable revision and page it.

Both existing sources expose relation-list methods that return arrays rather than database-paged relation queries. The adapter bounds its returned relation page and uses revision-bound cursors, but the current source method may materialize all matching relations. This limitation is explicit; a future E004.1P indexed relation-page API is needed before claiming fully bounded relation reads for very large graphs. This milestone does not modify E004.1P to add that API.

## 5. Error semantics

- `invalid_contract`: malformed source record, relation or cursor.
- `stale_snapshot`: source changed during a read or since a continuation cursor was issued.
- `not_found`: represented by `null` for a single record lookup.
- Invalid caller options raise `TypeError` or `RangeError`.

Backing-store exceptions are not silently converted into empty results.

## 6. Non-goals and safety

- No writes to E004.2B or E004.1P.
- No knowledge creation, relation creation, epistemic promotion or confidence update.
- No semantic candidate promotion and no lexical-score-to-confidence mapping.
- No evidence payload lookup, NLCI-006/007 migration or evidence-service implementation.
- No runtime wiring into NLCI-004 or the BRAIN-OS cognitive cycle.
- No changes to BRAIN-OS milestones or NLCI-001..007 schemaVersion 1 behavior.

## 7. Validation

CI runs on Node.js 22, 24 and 26:

1. NLCI-008 observation and knowledge-adapter tests.
2. NLCI-001..006 regression unchanged.
3. E004.1P's pinned `better-sqlite3` dependency is installed for real SQLite adapter tests.

Tests cover E004.2B and real E004.1P reads, pagination, stale cursors, epistemic/provenance/evidence preservation, malformed metadata, immutability and option bounds.
