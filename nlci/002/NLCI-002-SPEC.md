# NLCI-002 — English Utterance Structure

**Status:** Initial implementation
**Workstream:** Natural Language Cognitive Interface (NLCI)
**Dependency:** NLCI-001 raw English input envelope
**Runtime:** Node.js 22+
**Isolation:** Separate NLCI-002 directory and workflow. No existing BRAIN-OS milestone code is changed.

## Objective

Transform a validated NLCI-001 raw-text envelope into a deterministic, auditable structural analysis containing sentence spans, token spans, conservative utterance-type candidates, and connective-linked clause candidates.

This is a bounded rule-based structural baseline. It is not a general English parser and does not claim full language understanding.

## Input and output contracts

Input: a valid NLCI-001 envelope, checked using `validateEnglishInputRecord`.

Output:
- `schemaVersion: 1`, `capability: "NLCI-002"`
- source `recordId` and `textSha256`
- `offsetUnit: "utf16_code_units"` (JavaScript string-index convention)
- sentence array with exact source slices and half-open `start`/`end` offsets
- lexical token spans with exact source offsets
- `utteranceType` candidate: `statement`, `question`, `command`, `request`, or `undetermined`
- qualitative confidence and explicit rule evidence
- clause candidates and connective records with half-open source offsets

All offsets refer to the exact original input string. Sentence and clause text are source slices; no normalization or rewriting is performed. Results are deterministic for the same validated input.

## Processing rules

1. Sentence segmentation uses terminal punctuation with conservative handling for decimal points, a small documented abbreviation list, initials, repeated terminal punctuation, and closing quotation/bracket characters.
2. Tokenization identifies Unicode letter/number word forms and internal apostrophes/hyphens. Tokens are spans, not part-of-speech tags.
3. Utterance type is a rule-based candidate. Explicit question marks, common polite request forms, and a conservative imperative cue list are used. Ambiguous forms remain `undetermined`.
4. Clause analysis marks candidate spans around a bounded set of coordinating/subordinating connectives. It reports the connective and a provisional relation class; it does not assert that every side is a complete grammatical clause.
5. The analyzer never infers entities, claims, truth, intent, sentiment, or factual meaning.

## Limitations and non-goals

- No language detection, translation, morphology, part-of-speech tagging, dependency parsing, constituency parsing, coreference, named-entity extraction, semantic-role labelling, claim extraction, knowledge graph writes, evidence assessment, reasoning, memory, or response generation.
- No LLM, embedding, network, or external dependency.
- Heuristics are English-centric and intentionally incomplete. Abbreviations, quotations, informal punctuation, fragments, complex coordination, and context-dependent requests can be ambiguous.
- A connective's relation class is provisional and must not be treated as a semantic conclusion.
- Confidence is qualitative rule strength, not a calibrated probability.

## Acceptance criteria

- Reject invalid NLCI-001 envelopes.
- Preserve exact source text and offsets, including Unicode, punctuation, and whitespace.
- Deterministically segment representative multi-sentence input and avoid splitting common abbreviations and decimal numbers.
- Identify explicit questions and common request/command patterns; abstain when uncertain.
- Expose connective-linked clause candidates with exact spans and provisional relation labels.
- Test edge cases and unsupported/ambiguous constructions.
- Use only Node.js built-ins and NLCI-001 as the upstream dependency.
- Modify only `nlci/002/**` and `.github/workflows/nlci-002.yml`.
