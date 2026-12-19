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


## End-to-end BRAIN-OS delivery tracker — 2026-12-19

This tracker is subordinate to the existing milestone boundaries and merge governance. The user's standing instruction delegates routine merge execution after all gates pass; it does not waive independent review, required CI, branch protection, or evidence requirements.

| Workstream | State | Required completion evidence |
|---|---|---|
| E004.3 schema/migration lifecycle | OPEN — blocking | Transactional, versioned/idempotent setup; structural validation of pre-existing tables/indexes/triggers; fresh, repeat-open, interrupted-setup and incompatible-schema tests. |
| E004.3 evidence adoption atomicity | OPEN — blocking | Demonstrate all-or-nothing strict adoption under injected failure and concurrent changes; use a transaction boundary, not preflight alone. |
| E004.3 retention and referential integrity | PARTIAL | Preserve evidence/link immutability without cascading parent deletion silently destroying evidence links; tests for knowledge and relation deletion paths. |
| E004.3 timestamps and input contract | OPEN — blocking | Strict calendar-valid ISO-8601 parser; consistent contract across ledger, knowledge store and relation provenance; UTF-8 byte-limit, Unicode and malformed-input tests. |
| E004.3 backup/restore and process boundary | OPEN — blocking | Document supported single/multi-process model; exercise SQLite backup/restore including WAL state and verify hashes/links after restore. |
| CIV-001 provenance | OPEN — blocking | Resolve actual legacy refs from source records; register source payloads only when available; preserve unresolved status otherwise. |
| E004.3 independent review | NOT STARTED | Genuine independent architecture/security/data-integrity review with all blocking findings resolved. |
| English learning pilot | EXPERIMENT ONLY | Existing PR #301 is supervised, narrow and template-based. Port only after shared-core contract and regression review; no extra workflow beyond the three governed workflows. |
| Maths learning pilot | NOT IMPLEMENTED | Add a separate curriculum over the shared learning interface; number concepts, arithmetic, relations, patterns, fractions and multi-step held-out problems. |
| Shared E4–E7 learning interface | NOT ACCEPTED | Domain-neutral observe/train/remember/predict/apply/evaluate/correct/persist loop; no domain-specific hardcoding in core; confidence and abstention calibrated on held-out data. |
| Cross-domain evaluation | NOT STARTED | English and maths independently train and test; transfer tests distinguish genuine abstraction from memorised fixtures. |
| Mainline integration | BLOCKED | Integrate from current main via short-lived branches/PRs; exact-head CI, independent review, release validation, then merge and post-merge verification. |
| User test package | NOT READY | Reproducible local setup, clean SQLite DB, training datasets, held-out tests, interactive CLI/API, reset/retrain instructions and retained reports. |

### Integration and conflict-avoidance protocol

1. Treat current `main` as the sole integration base. Do not merge stale experiment branches wholesale.
2. Keep PR #301 and PR #304 as historical/working references until their changes have been reviewed against current main. Do not force-merge either.
3. Create one short-lived integration branch per coherent change, always from the latest main SHA.
4. Port only required source/tests/docs; omit the experiment-only English workflow and preserve the three-workflow repository policy.
5. After each merge, verify the merge SHA and post-merge BRAIN-OS CI before creating the next dependent branch.
6. Do not start E004.4/E004.5 implementation before E004.3 acceptance closes. E004.4-named CI remains regression only.
7. The final English/maths package is not complete until both domains run on the same accepted shared learning interface and pass independent held-out evaluation.

### Definition of finished working test model

A deliverable is considered ready for user testing only when:
- it starts from a clean checkout and clean SQLite database using documented commands;
- English and maths are selectable as separate training curricula;
- users can supply training examples, inspect learned records/rules and provenance, test unseen examples, submit corrections and rerun tests;
- learned state survives restart and can be reset deterministically;
- the report separates training performance from held-out generalisation and clearly records abstentions/errors;
- no prepared answer, hidden fixture, external LLM, or template is misrepresented as autonomous learning;
- exact-head CI, independent review, required release validation and post-merge mainline checks pass.

### Current evidence snapshot

- E004.1G is merged to main via PR #303.
- PR #304 remains draft/open; it is not E004.3 closure.
- PR #301 remains open and is a narrow supervised English experiment, not the shared English/maths learner.
- Its dedicated experiment workflow passed on its tested SHA, but this is not evidence that the branch is integrated with current main or that maths learning exists.
- No claim of a finished general-purpose BRAIN-OS model is authorised by these results.
