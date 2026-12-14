# P4.3A — Shared language-neutral acquisition core

## Goal
Move acquisition lifecycle mechanics into the BRAIN-OS shared cognitive architecture so language-specific components provide analysis evidence, not their own ingestion engines or stores.

## Implemented
- A language-neutral acquisition API accepts a BCP-47 language tag and an analyser adapter.
- The same core converts recognised tokens into candidate language records with exact Unicode code-point spans, stable IDs, source licence/provenance and unresolved-token diagnostics.
- The same core routes candidates through the existing P2 resumable ingestion pipeline and E004.2B knowledge adapter.
- Tamil's existing public acquisition functions remain compatible but delegate to the shared core.
- Tests exercise English and Tamil adapters through the same core and verify shared ingestion, allowlists, unknown tokens and epistemic status.

## Architecture constraints
- No language-specific database or parallel acquisition pipeline.
- No automatic promotion from candidate/hypothesis to validated.
- No invented meanings for unknown tokens.
- Language-specific analysers remain adapters; durable knowledge and ingestion are shared BRAIN-OS capabilities.

## Acceptance boundary
Passing tests demonstrate shared acquisition plumbing for multiple analyser adapters. They do not establish that the English fixture is a real English parser, that arbitrary languages can already be translated, or that BRAIN-OS has learned general grammar. The next phase must learn and validate morphology, grammar and cross-language alignments as shared knowledge records.
