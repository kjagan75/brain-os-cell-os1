# TLI-P1 — BRAIN-OS shared learning contracts

## Architectural decision

Language knowledge is a domain of BRAIN-OS knowledge. Tamil, English, Hindi and later languages use the same record envelope, E004.2B classification contract, evidence rules and eventual E004 graph persistence. This milestone does not create a language-specific learner, memory store or reasoning engine.

## Contracts delivered

- `language-learning-record.mjs`: versioned language records and directional alignment records.
- Language identifiers use BCP-47 tags and are not restricted to the initial Tamil/English pair.
- Each claim carries its own confidence and evidence references.
- Provenance requires source ID, source type, locator, licence and an ISO-8601 recorded-at timestamp.
- Normalisation uses Unicode NFC and returns detached copies. It does not infer a lemma, meaning or translation.
- Alignment records preserve direction, context, register through their linked language records, relation type, confidence and source/target spans.
- Span offsets are defined as Unicode code-point offsets.
- `brain-os-knowledge-adapter.mjs` maps each language claim into the existing E004.2B `normalizeKnowledgeRecord` contract. Claim-level confidence and evidence are retained; language, unit, register, review state and licence are tags.
- An item becomes E004 `validated` only when its review state is explicitly `approved` and it has evidence. A review label without evidence remains a hypothesis. Rejected claims with evidence become refuted.

## What this does not do

- It does not train or run a language model.
- It does not translate arbitrary sentences.
- It does not write to SQLite or create graph nodes/edges.
- It does not add a text-learning API to E002. E002 remains the cell coordination/learning experiment until an explicit, tested integration contract is designed.
- It does not claim that E004.2B's in-memory classifier is persistent.
- It does not automatically trust generated translations.

## OS integration sequence

1. Ingestion validates source material into language records.
2. Language analysis enriches records with explicitly evidenced morphology, syntax and semantic claims.
3. This adapter submits claims to the shared E004.2B classification model.
4. A later P4/P5 integration maps bilingual alignments and classified claims to the shared E004.1G SQLite graph.
5. The same BRAIN-OS retrieval/reasoning path will consume graph evidence for all language pairs.

## Test coverage

The contract suite checks Tamil input, Hindi (India) extensibility, BCP-47 validation, Unicode normalization, provenance requirements, confidence bounds, directional alignment, invalid spans, defensive copies, and adaptation into E004.2B. Passing these tests validates data shape and adapter compatibility only; it is not evidence of language understanding or translation quality.
