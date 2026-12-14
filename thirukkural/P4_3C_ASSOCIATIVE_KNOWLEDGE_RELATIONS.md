# P4.3C — Associative relationships in shared BRAIN-OS knowledge

## Goal
Connect acquired lexical, conceptual and grammatical knowledge through the existing E004 semantic relationship model. This is the associative-memory step: knowledge items can be connected and queried through incoming and outgoing relationships.

## Implemented
- `buildLanguageRelationCandidates` accepts a language tag, registered source metadata, timestamp and analyser-supplied relationship candidates.
- Supported relation types are the existing E004 types, including `translates_to`, `associated_with`, `part_of`, `instance_of`, `supports` and `derived_from`.
- Every candidate requires explicit endpoints, a stable source locator, confidence in [0,1] and one or more evidence references.
- Candidate IDs are deterministic, making repeated acquisition idempotent.
- `runLanguageRelationAcquisition` verifies both endpoints exist and persists through the existing shared E004 `addRelation` API.
- All acquired relations remain `proposed`; no relation is automatically validated.
- Tests verify persistence across SQLite close/reopen, incoming/outgoing relation queries, idempotency, missing endpoints and malformed candidates.

## Architecture constraints
- Uses the existing E004 SQLite knowledge store and relation schema; no new graph database or language-specific store.
- Relationship acquisition is a capability over shared BRAIN-OS knowledge, not a separate translation engine.
- Evidence and confidence remain attached to each relation.
- Validation still requires the existing explicit evidence-backed review process.

## Acceptance boundary
This establishes the acquisition and persistence lifecycle for semantic links. The tests use controlled fixtures and do not prove that BRAIN-OS can independently discover correct semantic relationships from arbitrary text. A language analyser or other evidence-producing capability must supply candidate links. General translation remains a later end-to-end capability test.
