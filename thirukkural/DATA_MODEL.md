# Thirukkural Intelligence — data model v1

## Kural record

- `schemaVersion`: integer schema version.
- `id`: stable identifier, e.g. `TK-0001`.
- `number`: canonical verse number 1–1330.
- `book`, `chapter`: structured location in the source edition.
- `sourceText`: exact Tamil text, edition identifier, source locator, rights status and checksum.
- `tokens`: ordered word/phrase units with source span, surface form, lemma candidates, gloss candidates, grammar notes and reviewer state.
- `translations.literal`: close rendering; candidate/validated status; author; evidence refs.
- `translations.contextual`: natural English rendering; candidate/validated status; author; evidence refs.
- `explanation.plainEnglish`: accessible explanation; must cite lexical/context evidence.
- `interpretations[]`: distinct reading, tradition/perspective if applicable, supporting evidence, counter-readings, confidence and review state.
- `modernApplications[]`: contemporary illustrative examples, explicitly not attributed to the original author.
- `alternatives[]`: variant lexical/interpretive readings and their evidence.
- `provenance[]`: source, creator/reviewer, source type, locator, licence, retrieval date and claim supported.
- `review`: draft/reviewed/approved state, reviewer roles and review date.
- `confidence`: calibrated 0–1 score for each claim/layer, not one misleading score for the whole verse.

## Epistemic separation

1. **Primary text:** what the selected edition prints.
2. **Lexical evidence:** what a word or grammatical construction may mean.
3. **Translation:** a translator's rendering, not the Tamil source itself.
4. **Explanation:** a clarification of a chosen reading.
5. **Interpretation:** philosophical or ethical inference; multiple readings may coexist.
6. **Application:** a modern analogy/example, not historical evidence.

## Provenance rules

- Every externally sourced claim must identify its source and locator.
- Every translation/explanation/interpretation must identify its author or generation process and evidence references.
- A claim cannot be promoted to approved without required human review.
- Draft/generated content must never be labelled as a scholarly quotation.
- Copyright/licence status is mandatory for imported translations and commentary.

## Confidence

Confidence is claim-local. A high-confidence transcription does not imply high-confidence interpretation. Confidence must not substitute for evidence or reviewer approval.
