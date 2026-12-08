# P4.4B — Evidence-backed bilingual language-knowledge acquisition

## Objective

Extend BRAIN-OS to acquire English and Tamil dictionary and grammar knowledge, map words and senses bidirectionally, and improve the shared OS knowledge graph through evidence. The user must not have to supply a complete dictionary or grammar reference.

This is not a separate translation engine, language-only database, or alternate learner. All source material must pass through shared P2 ingestion, E004.2B classification and the existing E004.1P SQLite knowledge store.

The full source catalogue, knowledge model, licence rules, delivery sequence and acceptance criteria are defined in [P4.4B bilingual knowledge loading plan](./P4_4B_BILINGUAL_KNOWLEDGE_LOADING_PLAN.md).

## Current code in this PR

The acquireTamilEvidence adapter is an initial evidence-admission adapter. It:
- Requires a source descriptor with source ID, name, HTTPS URI, explicit licence, dictionary source type and Tamil language scope.
- Requires source entries with HTTPS locators, source text and already analysed token candidates (surface, lemma, category and English gloss).
- Requires an independent verifyEvidence(locator, context) callback to return literal true before ingestion.
- Sends candidates through the language-neutral acquisition core, shared P2 ingestion, E004.2B classification and the existing E004.1P SQLite ingestion repository.
- Preserves source provenance and evidence references. New claims remain hypothesis.

## Important boundary

This adapter does not yet discover or download a full dictionary, parse a complete grammar reference, automatically analyse arbitrary dictionary entries, or map all English and Tamil senses. Its current test uses a synthetic example.org fixture; this is a contract test, not a live dictionary integration.

The PR is therefore the first acquisition boundary and the architecture plan. Subsequent implementation slices must deliver the source registry/licence gate, real dictionary loaders, grammar/corpus loaders, sense-level bilingual mapping and runtime integration described in the linked plan.

## OS alignment

- P2: shared source registration, ingestion and provenance.
- E004.2B: candidate classification.
- E004.1P: single persistent knowledge store.
- P3: associative retrieval.
- P4.3D: independent evidence review.
- P4.3E: retained corrections and relearning.
- P4.3F: conflict analysis.
- P4.4A: runtime retrieves the acquired knowledge from the same store.

No automatic approval, silent overwrite or confidence-only conflict winner is permitted.
