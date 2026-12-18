# E004.3 — Evidence and Provenance

## Objective
Provide durable, integrity-checkable evidence objects and explicit links from evidence to knowledge records and semantic relations. Keep source provenance distinct from epistemic status and confidence.

## Implemented first slice
- SQLite evidence ledger shares the existing E004.1P database and requires its knowledge_records and knowledge_relations tables.
- Each evidence object stores a stable ID, source type/reference, capture and record timestamps, media type, bounded UTF-8 text payload, metadata and computed SHA-256 digest.
- Evidence payloads and evidence links are append-only, enforced by SQLite triggers rather than API convention alone.
- Explicit many-to-many links attach evidence to knowledge records and semantic relations, with a caller-supplied role.
- Verification recomputes SHA-256 from the stored or caller-supplied content; mismatches are reported, not silently repaired.
- Foreign keys prevent dangling links. WAL and synchronous FULL match the existing local persistence durability settings.

## Validation
Dedicated tests cover hashing, successful and failed verification, persistence across close/reopen, knowledge/relation attachment, legacy-reference adoption and strict preflight, idempotency, invalid source/timestamp, 1 MiB payload limit, duplicate IDs/links, dangling targets, defensive copies, database-enforced immutability and missing prerequisite schema.

Run `npm --prefix e0041p test` or root `npm run test:e0041p`.

## Explicit limitations
- This is an append-only evidence registry, not a source-authenticity oracle. A digest proves byte consistency against the stored digest, not that the source claim is true or trustworthy.
- The initial payload contract is UTF-8 text up to 1 MiB. Binary/large artifacts remain external; the ledger stores their reference and metadata, not their bytes.
- Source references are identifiers/locators; this stage does not fetch URLs, authenticate publishers, validate signatures or independently retrieve GitHub artifacts.
- Added a safe adoption adapter for legacy E004.2 evidenceRefs. It links only references resolving to registered evidence, reports unresolved references, supports strict preflight without partial writes, and is idempotent. The CIV-001 seeded refs remain unresolved until actual source payloads are registered.
- The ledger records evidence and links but does not itself promote knowledge to validated status or decide whether evidence supports a claim.
- Multi-process contention, backup/restore and tamper-evident audit chaining beyond per-object SHA-256 require further validation.

## Acceptance status
Implementation slice is ready for exact-head CI and independent review. E004.3 is not closed until the complete E004.3 acceptance suite, migration/adoption checks and independent review pass.
