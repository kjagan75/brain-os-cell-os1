# P4.1 — Shared multilingual knowledge persistence

## Objective

Persist language units and their claim-level knowledge in the same E004.1P SQLite store used by BRAIN-OS. Tamil and English are language-tagged data in the shared knowledge system, not separate translation applications or databases.

## Delivered

- `brain-os-language-integration.mjs` validates language records using the existing P1 contracts.
- Each language unit is stored as a shared knowledge record with language, unit type, register, surface form, normalized form, lemma, provenance and evidence references.
- Each claim is adapted through the existing E004.2B knowledge contract and persisted in the same store.
- A bilingual alignment becomes a directed `translates_to` relation from the source language unit to the target language unit.
- Alignments are always persisted as `proposed`; the alignment's review label alone does not promote an edge to validated. Existing E004.2B / E004.1P evidence-backed relation review is required.
- Existing associative retrieval can hydrate from the shared SQLite records and traverse the directed relation.
- No separate language database, translation-only retrieval engine, or LLM dependency is introduced.

## Important limits

This milestone provides shared persistence and directed retrieval of explicitly supplied language records and alignments. It does not learn translations from raw text, generate a translation for arbitrary sentences, infer missing bilingual alignments, or establish that a stored alignment is linguistically correct. The current Thirukkural translator remains a bounded deterministic prototype.

## Validation

The integration tests exercise Tamil and English records in one SQLite database, persistence of a proposed Tamil-to-English edge, restart persistence, forward-only associative retrieval, missing-endpoint rejection, and SQLite WAL initialization.

The SQLite WAL retry helper was also corrected: the prior implementation recursively called itself rather than executing the WAL pragma. This defect would prevent reliable store initialization and is fixed here.
