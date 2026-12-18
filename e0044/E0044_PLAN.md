# E004.4 — Retrieval and Updating

## Objective
Provide deterministic, inspectable retrieval over explicitly classified knowledge that survives process restarts, then add evidence-aware retrieval and controlled updating in separately validated increments.

## Scope and boundaries
- E004.4 builds on E004.1P SQLite persistence, E004.2B classification/retrieval and E004.3 evidence provenance.
- E004.4.1 adds a SQLite-backed hydration/write-through adapter for E004.2B classified records and semantic relations.
- Classification is always explicit. Missing or invalid classification is rejected; ordinary persistence records are not promoted automatically.
- The current retrieval algorithm remains deterministic Unicode token overlap plus bounded traversal of explicit relations. This milestone does not claim embeddings, semantic understanding or autonomous inference.
- E005's knowledge-revision repository remains the authority for belief revision history; E004.4 must integrate with it rather than create a competing revision ledger.

## E004.4.1 implementation contract
- Use the existing open E004.1P SqliteKnowledgeStore; do not create another database or schema.
- Store classification fields in a versioned brainOsClassification metadata envelope.
- Persist semantic relations using the existing SQLite relation table.
- Hydrate only records carrying the supported classification envelope.
- Fail closed on malformed/unknown classification metadata and invalid relations.
- Expose an explicit refresh operation and the loaded SQLite revision.
- Preserve evidence references and relation provenance in returned retrieval paths.
- Do not silently classify generic records or invent evidence.

## Acceptance criteria
1. Classified records and semantic relations survive close/reopen and hydrate identically.
2. Retrieval after restart returns the expected direct and relation-expanded records.
3. Unclassified persistence records remain outside the knowledge classification.
4. Invalid stored classification is rejected, not guessed or dropped.
5. Validated knowledge/relations retain evidence references.
6. Refresh observes later committed writes and exposes the corresponding store revision.
7. Existing E004.1P and E004.2B tests remain green.

## Deferred increments
- E004.4.2 evidence-ledger-backed retrieval and evidence verification status.
- E004.4.3 controlled updates integrated with E005 revision heads/events; no in-place belief overwrite.
- E004.4.4 unfamiliar-query, contradiction, missing-evidence and retrieval-quality evaluation.
- E004.4.5 independent review and closure decision.

## Limitations
Token overlap remains lexical and can miss synonyms/paraphrases. SHA-256 integrity in E004.3 does not prove source authenticity. A successful adapter test is not evidence of real-world semantic retrieval quality or AGI.
