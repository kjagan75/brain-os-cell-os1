# P3.1 — Durable Semantic Relationships

## Purpose
P3.1 extends the shared E004.1P SQLite knowledge store so E004.2B semantic relationships survive process restarts. It is shared infrastructure; it is not specific to Thirukkural or translation.

## SQLite schema
The store schema advances from version 1 to version 2. Opening an existing version 1 database creates the `knowledge_relations` table and indexes inside a transaction, then records schema version 2. Existing knowledge rows are retained.

Each relation persists:
- Stable relation ID and source/target knowledge IDs
- Relation type and status (`proposed`, `validated`, or `rejected`)
- Confidence in the inclusive range [0, 1]
- Provenance (source type, source reference and ISO timestamp)
- Evidence references

Foreign keys require both endpoints to exist in `knowledge_records`. Self-relations are rejected. Validated relations require at least one evidence reference. Relation writes are serialized through the same per-instance write queue as knowledge writes and committed transactionally.

## API
- `await store.addRelation(relation)`
- `store.getRelation(id)`
- `store.listRelations()`
- `store.getRelationsFor(knowledgeId)`

The API stores the same normalized relation shape used by E004.2B. On restart, callers can hydrate `KnowledgeClassification` using persisted knowledge metadata and `store.listRelations()`; the existing associative retriever can then traverse those restored links.

## Validation
Run `npm run test:e0041p` or the full root `npm test` suite.

Tests cover restart durability, retrieval after hydration, evidence/provenance retention, endpoint constraints, relation validation, duplicate IDs and migration from schema version 1.

## Scope limits
- Relation creation is still explicit; no automatic relationship discovery is implemented.
- This change does not add semantic embeddings, inference or general translation.
- Multi-process concurrent ingestion coordination remains a separate concern.
