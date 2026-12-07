# Thirukkural Intelligence — Project A

**Status:** Initial application design and schema prototype  
**Parent:** BRAIN-OS application interface; not a new cognitive core  
**Runtime target:** Node.js 20+, CPU-first, no mandatory LLM or network dependency

## Objective

Build a grounded Tamil-to-English understanding and explanation application for all 1,330 Thirukkural couplets. It must preserve the Tamil source, separate lexical gloss from translation and interpretation, represent ambiguity, and attach provenance to every externally sourced claim.

This is an application-level validation of BRAIN-OS language, semantic representation, knowledge retrieval, reasoning, generation and metacognition. General Tamil capability is the reusable foundation; Thirukkural is a specialised classical-Tamil application. It is not evidence of AGI by itself.

## User-facing output contract

For each Kural, expose independently:

1. Exact Tamil couplet and its source/edition.
2. Word segmentation and lexical glosses, including grammatical notes where reviewed.
3. Literal English rendering.
4. Contextual English rendering.
5. Plain-English explanation.
6. Deeper ethical/philosophical interpretation, explicitly labelled as interpretation.
7. A modern-life example, labelled as an illustrative application rather than the original author's intent.
8. Alternative readings and known scholarly disagreements.
9. Confidence, review status, source citations and provenance.

Never collapse these layers into one unqualified paragraph. Never present a generated interpretation as a verified historical fact.

## Architecture

- **Source corpus:** versioned Tamil text records; retain source spelling and punctuation; no silent normalisation.
- **Lexical layer:** token sequence, lemma/gloss candidates, morphology and grammatical relations.
- **Semantic layer:** concepts, entities, relations, themes and cross-Kural references using the existing E004.2B knowledge model where appropriate.
- **Interpretation layer:** separate records for literal, contextual, philosophical and contemporary readings.
- **Generation:** deterministic templates/rules first; optional LLM adapters later. Any generated text remains a candidate until evaluated/reviewed.
- **Evidence:** source edition, translator/commentator, publication details, URL/page/verse references, retrieval date, licence and exact supported claim.
- **Evaluation:** Tamil expert review, bilingual review, blind comparison, semantic coverage, omission/addition checks, ambiguity handling and consistency across Kurals.

The application must work with external model adapters disabled. A language model may propose candidate phrasing, but it is not the source of truth.

## Data and copyright policy

- The classical Tamil source text may be used only after its chosen edition and text rights are checked.
- Do not copy modern translations, commentaries or published explanations into the corpus without a verified public-domain status or a suitable licence/permission.
- Prefer independently authored translations and explanations, with reviewer attribution and version history.
- Store bibliographic metadata and short evidence references; do not ingest copyrighted books wholesale without permission.
- Keep source text, translation, commentary and our own interpretation in distinct fields and records.

## Phased delivery

### TKI-001 — Data contract and Kural 1 vertical slice
- Define a strict versioned record schema.
- Preserve original Tamil exactly.
- Separate word gloss, literal translation, contextual translation, explanation and interpretation.
- Require provenance and review status.
- Add deterministic validation and tests, including negative tests for missing evidence and mixed-up epistemic layers.

### TLI-002 — General Tamil grammar and morphology\n- Add productive noun case and verb inflection analysis, agreement, tense/aspect/mood and common derivational patterns.\n- Add sentence parsing and English word-order generation.\n- Expand test coverage with native-speaker-verified examples and counterexamples.\n\n### TKI-002 — Corpus ingestion and integrity
- Select and document a source edition and rights basis.
- Import all 1,330 Kurals without altering source text.
- Verify count, numbering, chapter/section structure, duplicate IDs, missing verses and source checksums.
- Preserve variant readings instead of overwriting them.

### TKI-003 — Lexical and grammatical analysis
- Create word-level segmentation and candidate glosses.
- Represent ambiguity and morphology; do not force one gloss when multiple readings are defensible.
- Obtain Tamil-language expert review.

### TKI-004 — Grounded English translation
- Produce literal and contextual drafts separately.
- Link every meaningful choice to lexical/context evidence.
- Compare multiple independent translations only where rights permit; record differences without copying protected text.

### TKI-005 — Explanation and interpretation
- Generate plain-English explanation, deeper interpretation and modern example as distinct artefacts.
- Label interpretation and illustrative examples clearly.
- Support alternative readings and confidence calibration.

### TKI-006 — Evaluation and review
- Establish a reviewed gold set spanning all three books and varied themes.
- Blind-review by qualified Tamil and English reviewers.
- Measure semantic preservation, omissions, unsupported additions, readability, consistency and reviewer agreement.
- Do not claim completion based only on automated tests.

### TKI-007 — Full corpus release
- Complete all 1,330 records, provenance, review status and quality gates.
- Publish reproducible data/build process and a transparent limitations report.

## TKI-001 acceptance criteria

- Node.js 20+ and no runtime dependencies.
- Valid records preserve the exact Tamil couplet and all output layers separately.
- Missing provenance, invalid confidence, unsupported status transitions, duplicate word positions and absent required fields are rejected.
- Interpretations and modern examples cannot be marked as primary-text quotations.
- Unreviewed content is visibly marked as draft.
- Unit tests cover valid and invalid records.
- No claim is made that the single Kural 1 example represents expert-reviewed translation quality.

## First vertical slice: Kural 1

Use the familiar opening couplet as a schema fixture only. Its English wording and interpretation are explicitly draft material pending comparison with licensed scholarly sources and Tamil reviewer assessment. The fixture demonstrates the data shape, not an authoritative translation.

## Non-goals for TKI-001

- No claim of autonomous mastery of classical Tamil.
- No automatic import of copyrighted translations or commentaries.
- No LLM dependency.
- No publication-ready translation of all 1,330 Kurals.
- No silent resolution of philosophical or religious disagreement.
