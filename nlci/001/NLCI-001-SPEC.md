# NLCI-001 — English Input Envelope

**Status:** Initial implementation
**Workstream:** Natural Language Cognitive Interface (NLCI)
**Isolation:** Independent parallel workstream; no existing milestone implementation is modified.
**Runtime:** Node.js 22+ (tested on supported LTS lines).

## Objective

Accept raw English text and create a validated, versioned, auditable input envelope that later NLCI stages can consume.

NLCI-001 is an input-boundary milestone. It does not claim to understand, classify or assess the text.

## Contract

The input record contains:

- `schemaVersion: 1`
- `capability: "NLCI-001"`
- a stable caller-supplied or generated `recordId`
- `language: "en"` (an explicit API contract declaration, not automatic language detection)
- `inputType: "raw_text"` (does not classify the text as a statement, question or command)
- `text`: the exact original JavaScript string, including whitespace and punctuation
- `textSha256`: SHA-256 of the exact UTF-8 input string
- `provenance.sourceType: "user_input"`
- `provenance.sourceRef`: the input record identifier
- `provenance.recordedAt` and top-level `receivedAt`: canonical ISO-8601 UTC timestamps

The envelope and nested provenance are immutable. Validation returns a defensive immutable copy.

The SHA-256 value is an integrity fingerprint for detecting accidental or unauthorised content changes when compared with a trusted expected value. It is not a digital signature, does not authenticate the submitter and does not independently prove provenance: an actor able to replace the text can also calculate a new hash.

## Validation rules

1. Input must be a non-empty string after a whitespace-only check.
2. Preserve the original string exactly; do not trim, normalise Unicode, rewrite punctuation or alter line breaks.
3. Maximum input length is 10,000 JavaScript UTF-16 code units.
4. Record IDs must be non-empty strings of at most 128 characters.
5. Timestamps must be valid canonical ISO-8601 UTC timestamps.
6. Validation must reject unsupported schema versions, capability/language/type mismatches, invalid provenance and content-hash mismatches.
7. No semantic, lexical or grammatical judgement is made.

## Explicit non-goals

- Language identification or translation.
- Tokenisation, sentence splitting, grammar parsing or morphology.
- Entity extraction, claim detection or semantic representation.
- Knowledge classification, memory retrieval or graph writes.
- Evidence assessment, reasoning, confidence estimation or response generation.
- LLM calls, embeddings, network access or external services.

## Acceptance criteria

- Exact input text survives create/validate round trips.
- Unicode, punctuation, tabs and newlines are preserved.
- Identical text produces an identical content hash.
- Invalid and oversized inputs are rejected.
- Tampered hashes and invalid provenance are rejected.
- Returned records cannot be mutated.
- Tests run using Node's built-in test runner without adding dependencies.
- No files outside the NLCI-001 boundary and its dedicated workflow are changed.
