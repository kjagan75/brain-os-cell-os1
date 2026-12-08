# P4.4B — Evidence-backed Tamil lexical acquisition

## Purpose

Allow BRAIN-OS to extend Tamil vocabulary from independently verified external references through the existing shared P2 ingestion and E004.1P SQLite knowledge store. This is an acquisition capability, not a separate translation engine or dictionary database.

## Input contract

`acquireTamilEvidence` accepts:
- A source descriptor with a stable source ID, HTTPS URI, explicit licence, `external_reference` source type and Tamil language scope.
- Source entries with HTTPS evidence locators, the cited source text and token analyses (surface, lemma, category and English gloss).
- A caller-supplied `verifyEvidence(locator, context)` callback. Every locator must return literal `true` before any ingestion starts.

## Processing

1. Validate source identity, licence, language, locators, source text and token spans.
2. Independently verify every evidence locator.
3. Adapt the supplied token analyses through the language-neutral acquisition core.
4. Submit claims through shared BRAIN-OS P2 ingestion and E004.2B classification.
5. Persist lexical category and gloss claims in the existing E004.1P SQLite store with source provenance and evidence references.

New claims remain `hypothesis`. The module does not self-approve, choose between competing meanings, or claim that a verifier's existence proves the source is authoritative.

## Tests

- Verified source creates evidence-linked lexical claims in shared SQLite.
- Claims remain hypotheses after ingestion.
- Failed verification writes no knowledge.
- A token absent from its cited source text is rejected.
- Missing licence/source metadata is rejected.

## Boundaries and next integration

The verifier is an adapter contract; production deployment must connect it to a real retrieval/checking service and preserve reviewer identity. The caller supplies analysed lexical candidates, so this milestone does not yet discover word meanings autonomously or establish Tamil parsing accuracy.

The next integration step is to feed these acquired records into the P4.4A runtime, review candidate meanings with P4.3D evidence checks, and use P4.3F conflict analysis where sources disagree. Translation outputs must continue to disclose unresolved words and hypothesis status.
