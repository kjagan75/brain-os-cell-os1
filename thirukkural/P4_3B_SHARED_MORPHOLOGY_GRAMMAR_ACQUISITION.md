# P4.3B — Shared morphology and grammar acquisition

## Goal
Extend the P4.3A language-neutral acquisition lifecycle so analyser adapters can contribute reusable morphology and grammar hypotheses to the same BRAIN-OS knowledge architecture.

## Implemented
- `buildLanguageStructureRecords` accepts a BCP-47 language tag and a caller-supplied analyser.
- Token morphology is captured as evidence-linked `lexeme` records with `morphology` claims.
- Sentence-level grammar candidates are captured as `grammar-rule` records with `grammar-rule` claims.
- Source locators, licence, register, timestamps and Unicode code-point spans are retained.
- Missing or malformed morphology/grammar evidence is reported as unresolved diagnostics rather than guessed.
- `runLanguageStructureAcquisition` routes both record types through the existing shared P2 ingestion pipeline and E004.2B knowledge adapter.
- Tests use English and Tamil analyser fixtures against the same acquisition API, then verify shared classification and persistence contracts.

## Architecture constraints
- No language-specific engine, database, or alternate ingestion path is introduced.
- The analyser remains an adapter that supplies candidate analysis; it does not own durable memory.
- All new knowledge remains candidate/hypothesis until separately reviewed with evidence.
- Morphology and grammar are represented as reusable shared knowledge records. Cross-token and cross-language graph relationships are a later step.

## Acceptance boundary
These tests establish the shared acquisition and persistence path for morphology and grammar candidates. They do not prove broad English or Tamil parsing accuracy, automatic grammar induction, or general translation capability. The fixtures are contract tests, not trained language models or production linguistic analysers.
