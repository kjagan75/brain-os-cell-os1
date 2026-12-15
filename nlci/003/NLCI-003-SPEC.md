# NLCI-003 — Semantic Representation

**Status:** Initial deterministic prototype
**Workstream:** Natural Language Cognitive Interface (NLCI)
**Dependency:** NLCI-001 input envelope and NLCI-002 utterance structure
**Runtime:** Node.js 22+
**Isolation:** `nlci/003/**` and `.github/workflows/nlci-003.yml` only.

## Objective

Convert NLCI-002 sentence, token, clause and connective candidates into an auditable, source-aligned semantic *candidate representation*. It records what a bounded set of English patterns appear to express; it does not assert truth, resolve real-world identity, or claim complete language understanding.

## Output contract

- `schemaVersion: 1`, `capability: "NLCI-003"`
- source record ID, source text SHA-256, and UTF-16 code-unit offset convention
- sentence references and clause candidate records
- entity/referent mention candidates with exact source spans and mention kind
- predicate/event candidates with predicate lemma, surface form, subject/object candidate references, polarity, tense, aspect, modality, and source spans
- property candidates for bounded copular patterns
- connective relation candidates carried forward as provisional
- explicit ambiguity/unsupported-pattern records
- deterministic, immutable output

Every span is a half-open range into the exact original input. Each extracted surface string must equal the corresponding source slice. IDs are local to one analysis and are not persistent identity keys.

## Bounded extraction

1. Reuse NLCI-002 output; do not re-tokenize or normalize the source.
2. Use a documented, intentionally small English verb lexicon and regular patterns to find candidate predicates.
3. Build local subject and object candidates around a recognized predicate. Do not silently invent a missing subject/object.
4. Detect explicit negation cues (for example, `not`, `never`, `no`) in a bounded window.
5. Infer tense/aspect only where supported by explicit auxiliaries or conservative verb-form cues; otherwise emit `unknown`.
6. Detect modal auxiliaries (for example, `may`, `might`, `must`, `should`, `can`, `could`, `will`, `would`) as modality candidates.
7. For copular patterns, expose a property candidate rather than forcing an event interpretation.
8. Pronouns are referent mentions with `resolution: "unresolved"`; no cross-sentence/coreference resolution is attempted.
9. Preserve NLCI-002 connective relation labels as provisional, not verified semantic relations.
10. Emit ambiguity/coverage notes whenever no supported predicate pattern is found or a clause is incomplete.

## Explicit non-goals

No general POS tagging, morphology, dependency/constituency parsing, named-entity recognition, coreference resolution, word-sense disambiguation, semantic-role labelling, ontology alignment, entity linking, knowledge graph writes, grounding, evidence assessment, truth/fact checking, causal inference, planning, reasoning, memory, dialogue state, response generation, LLM, embeddings, or network access.

## Acceptance criteria

- Reject invalid NLCI-001 envelopes through NLCI-002 validation.
- Preserve exact source spans and UTF-16 offsets, including supplementary Unicode.
- Represent supported subject–predicate–object candidates without asserting completeness.
- Represent negation, tense, aspect and modality distinctly; unknown values remain explicit.
- Represent copular properties separately from event predicates.
- Keep pronoun references unresolved and relation labels provisional.
- Emit ambiguity rather than inventing unsupported structure.
- Deterministic output and deep immutability.
- Node.js 22/24/26 regression workflow.
- No changes outside the isolated NLCI-003 directory and workflow.
