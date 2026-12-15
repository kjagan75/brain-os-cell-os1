# NLCI-006 — Persistent Evidence Registry

**Status:** Initial implementation
**Workstream:** Natural Language Cognitive Interface (NLCI)
**Dependencies:** NLCI-001 through NLCI-005; Node.js built-in SQLite
**Isolation:** `nlci/006/**` and `.github/workflows/nlci-006.yml` only.

## Objective

Provide an NLCI-owned persistent registry for source-declared evidence metadata and implement the exact read-only `listEvidence()` adapter consumed by NLCI-005. This closes the current prototype gap without changing E004.2B or any BRAIN-OS milestone.

## Record contract

Each record contains:
- `id`: unique evidence reference ID;
- `knowledgeId`: exact target knowledge-record ID;
- `stance`: one of `supports`, `contradicts`, `contextual`, `unknown`;
- `sourceType`: declared source category;
- `sourceRef`: provenance reference;
- `recordedAt`: valid ISO-8601 timestamp with timezone.

The registry stores metadata only. It does not store or interpret evidence text.

## Storage and API

- Use Node.js built-in `node:sqlite`; no third-party runtime dependency.
- SQLite schema version 1, strict table constraints, primary-key uniqueness and an index by knowledge ID.
- `openNLCIEvidenceRegistry({ databasePath })` opens a persistent database; `:memory:` is supported for tests.
- `addEvidence(record)` validates and appends a record. Existing IDs cannot be overwritten.
- `getEvidence(id)` returns one immutable record or null.
- `listEvidence()` returns immutable records in deterministic binary ID order and exactly matches NLCI-005's adapter shape.
- `evidenceCount` reports the number of records.
- `close()` closes the database; later operations fail explicitly.
- Records are append-only in this milestone; no update/delete API is exposed.

## Safety and epistemic boundaries

- No evidence text, semantic entailment, relevance judgement, credibility ranking, source-independence inference, corroboration claim, truth verdict, confidence calculation or knowledge-status promotion.
- The registry does not assert that a source-declared stance is correct.
- A `knowledgeId` is a declared target key, not proof that the referenced knowledge record exists or is true.
- No changes to E004.2B, knowledge classification, graph storage, BRAIN-OS runtime, memory or existing milestones.
- No network, LLM or embeddings.

## Acceptance criteria

- Persist records across close/reopen using the same database path.
- Enforce required fields, stance enum, calendar-valid timestamps and unique IDs.
- Preserve exact source-declared metadata after persistence.
- Return deterministic immutable adapter snapshots.
- Reject writes after close and invalid schema versions.
- Demonstrate direct compatibility with NLCI-005's `listEvidence()` adapter.
- Run the full NLCI-001 through NLCI-006 regression on Node.js 22, 24 and 26.
- Modify only the NLCI-006 directory and its dedicated workflow.

## Known limitations

This is a local single-process registry prototype. It does not provide multi-process write coordination, encryption at rest, access control, distributed replication, evidence payload storage, source verification or transactional integration with an external knowledge store. Those require separate design and threat-model review.
