# BRAIN-OS Tamil Language Intelligence (TLI) and Thirukkural Application

**Status:** Prototype under active development  
**Parent:** BRAIN-OS application capability; not a separate intelligence core  
**Runtime:** Node.js 20+, CPU-first, no mandatory LLM  
**Current development branch:** tli-002-morphology (PR #9; not merged)

## Objective

Build a reusable Tamil language engine that can analyse and translate ordinary modern Tamil first, then extend it with classical Tamil vocabulary, grammar and poetic constructions. Thirukkural is a demanding specialist test application of that shared engine, not the boundary of its language capability.

This is a deterministic lexicon-and-rule implementation today. It is not a trained neural translator and must not be described as fluent or complete Tamil understanding.

## Current implementation

- Unicode NFC normalisation and whitespace tokenisation.
- Lexical entries with lemma, category, English gloss and selected grammatical/semantic features.
- Selected pronoun and verb-form recognition.
- A small set of ordinary sentence-generation rules.
- Unknown-word detection and explicit analysis-only results for unsupported structures.
- A compositional paired-priority construction that can analyse Kural 1 from lexical roles, rather than matching the complete couplet string.
- A structured semantic representation for that Kural construction.
- Tests for supported examples, unknown vocabulary and unsupported grammar.

## Architecture layers

1. **Input normalisation:** Tamil Unicode normalisation, punctuation, token boundaries and sentence segmentation.
2. **Lexical analysis:** token lookup, lemma candidates, parts of speech, lexical senses and provenance.
3. **Morphology:** productive noun case suffixes, number, person, tense/aspect/mood and derivational patterns.
4. **Syntax:** constituent/dependency structure, Tamil SOV ordering, agreement, clause boundaries and poetic constructions.
5. **Semantics:** compositional predicate/argument representation, semantic roles, time, negation, modality, ambiguity and discourse relations.
6. **Translation generation:** reorder the semantic representation into English, generate tense/agreement/articles/prepositions and preserve unresolved ambiguity.
7. **Evidence and confidence:** record whether an output came from a rule, reviewed lexical source, corpus statistic or optional model adapter.
8. **Evaluation:** held-out sentences, adversarial examples, native-speaker review and error analysis.

Each layer must expose structured output and tests. Do not silently jump from unknown words to a fluent-looking sentence.

## Milestones

### TLI-001 — Core input and lexical engine
- Normalisation, tokenisation and lexical categories.
- Lexicon records with multiple senses and provenance fields.
- Unknown-word handling and reproducible analysis output.

### TLI-002 — Morphology
- [x] Initial conservative morphology module: explicit noun paradigms for மரம், வீடு, புத்தகம் and தமிழ்.
- [x] Noun case coverage: nominative, accusative, dative, locative, instrumental, genitive and ablative.
- [x] Candidate-only suffix analysis for unknown nouns and finite verb endings.
- [x] Integrated detailed morphology into general Tamil token analysis.
- [x] Add reviewed plural case paradigms for மரம், வீடு and புத்தகம்.
- [ ] Expand reviewed singular/plural paradigms and test sandhi/stem alternations with native-speaker review.
- [x] Add explicit first-, second- and third-person pronoun inflection paradigms with case features.
- [x] Add explicit demonstrative and interrogative pronoun form recognition (இவன்/இவள்/இது/இவை; யார்/எது/எவை), without treating இந்த/அந்த determiners as pronouns.
- [x] Add explicit singular and plural/honorific reflexive-form candidates (தான்/தாம் paradigms); retain syntax-dependent ambiguity with emphatic use.
- [x] Add conservative candidate recognition for selected future endings and additional past-person endings; lemma and meaning remain unresolved.
- [ ] Expand reviewed verb paradigms, aspect/auxiliary constructions, negation and mood; validate against held-out native-reviewed sentences.
- Preserve ambiguity; do not strip suffixes when the segmentation is uncertain.

### TLI-003 — Grammar and parsing
- [x] First-pass Tamil SOV parser with explicit nominative subject and case-marked complements.
- [x] Attach இந்த/அந்த demonstrative determiners to a following recognised case-marked noun head.
- [x] Attach a small reviewed adjective set to a following explicit noun head.
- [x] Attach an explicitly lexicon-listed genitive possessor to a following explicit noun head.
- [x] Build explicit noun-phrase records with head, case, token span and attached modifiers.
- [x] Keep modifiers within their nearest following noun-phrase head; parse multiple case-marked noun phrases in one SOV clause.
- Expand reviewed adjective/genitive noun phrase coverage beyond the initial forms; add verb phrases and clause boundaries.
- [x] Accept an explicitly inflected nominative lexical noun as a clause subject, not only a pronoun.
- [x] Check explicitly represented subject–predicate person, number and gender features; report mismatches as partial parses rather than silently accepting them.
- [x] Attach reviewed determiners, adjectives and possessive modifiers to explicit nominative subject noun phrases as well as case-marked complements.
- Agreement and common word-order variation beyond the small reviewed agreement set.
- [x] Parse a small explicitly reviewed set of finite negative verb forms; preserve the tense ambiguity of -வில்லை forms instead of forcing a single English tense.
- Questions, auxiliary constructions, postpositions and compound sentences.

### TLI-004 — Compositional semantics
- [x] Add conservative compositional event frames for reviewed predicates (read, go, come, drink, eat, speak, grow).
- [x] Assign agent/speaker/undergoer, theme/content, destination, location, instrument, source, companion and possessor roles only from explicit syntax/case evidence.
- [x] Preserve tense, negation, time expressions and noun-phrase modifiers as separate semantic fields.
- [x] Keep unresolved syntax, unknown vocabulary and unreviewed predicates partial; semantic output never authorises translation.
- [ ] Expand predicate frames and distinguish experiencer, recipient, beneficiary, cause, goal and result roles with reviewed valency evidence.
- [ ] Add clause-level scope, modality, conditionals, quantification, coreference and discourse relations.
- [ ] Add alternative semantic readings for genuinely ambiguous Tamil constructions and evaluate on held-out examples.
- [ ] Validate TLI-004 with GitHub Actions; the first pull-request run (run 105) ended in `startup_failure` before creating a job, so no test result is available yet.

### TLI-005 — English generation and translation
- Natural English ordering, articles, tense/aspect and prepositions.
- Literal and natural renderings kept separate.
- Unsupported or ambiguous input yields partial analysis, not fabricated certainty.

### TLI-006 — General Tamil evaluation
- Build a held-out test set spanning conversation, family, work, education, travel, news and technical language.
- Have native Tamil speakers validate source meaning and English output.
- Measure word coverage, morphology, syntax, semantic preservation, unsupported additions and fluency.
- Report performance by construction and domain, not one misleading accuracy number.

### TLI-007 — Classical Tamil extension
- Classical lexical senses, inflectional variants, poetic syntax, ellipsis, metre-related features and historical usage.
- Use licensed/public-domain primary sources and independently authored annotations.
- Keep modern and classical registers distinct.

### TKI-001 — Thirukkural record and source contract
- Preserve the exact Tamil text and edition provenance.
- Separate word gloss, literal translation, contextual translation, explanation and interpretation.
- Keep unreviewed content as candidate material.

### TKI-002 — Kural corpus and rights
- Select a verifiable edition and document its rights basis.
- Verify all 1,330 couplets, numbering, chapters, variants and checksums.
- Do not ingest copyrighted modern translations/commentaries without permission.

### TKI-003 — Kural analysis
- Reuse the shared lexical/morphology/syntax engine.
- Add classical constructions only when supported by evidence and tests.
- Attach provenance and alternative readings.

### TKI-004 — Translation, explanation and interpretation
- Generate literal and contextual drafts separately.
- Keep philosophical interpretations and modern examples explicitly labelled.
- Require source references and reviewer attribution.

### TKI-005 — Evaluation and release
- Review representative Kurals from all three books.
- Expand to all 1,330 only after quality gates are met.
- Publish limitations and reviewer status transparently.

## Kural 1 test case

Input:
`அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.`

Current candidate natural rendering:
“Just as the letter A is first among all letters, the Primordial One is first in the world.”

This is a prototype rendering, not an authoritative or expert-approved translation. The engine recognises a compositional paired-priority pattern from seven lexical roles. It does not yet implement general classical Tamil syntax or resolve all religious/philosophical readings of `ஆதி பகவன்`.

## Generation and model policy

- Core lexical, morphological, syntactic and semantic processing must run without an LLM.
- External translation/foundation models may later be optional specialist adapters, with provenance and evaluation.
- Never call an external model's output an independently generated BRAIN-OS result.
- Keep source text, evidence, candidate translations and human-approved translations separate.

## Definition of done

The engine is not “full” merely because it can translate one Kural or a few memorised examples. General readiness requires broad held-out evaluation, native-speaker review, documented coverage and honest error rates. AGI is a separate, much larger research objective.


### V0.3.16 — Explicit Qwen-backed Thirukkural translation task
- Reuse the shared BRAIN-OS cognitive engine for goal, evidence and deterministic capability planning.
- Add an optional Qwen-MT adapter for Tamil → English translation and a separate Qwen language-model call for explanation.
- Preserve Tamil source, translation and interpretation as separate outputs with provider/model/request provenance.
- Label both model outputs `model_generated_unverified`; successful API responses are not independent validation.
- No credentials or network calls in CI. Adapter and orchestration tests use injected mock responses.
- Live execution requires a user-configured `DASHSCOPE_API_KEY` (or `QWEN_API_KEY`) and `QWEN_BASE_URL`; invoke explicitly with `npm run brain-os:thirukkural-qwen`.
- External API calls are user-invoked host actions; they are not autonomous background execution and do not alter the deterministic core.
- Independently review Tamil source and model output before promoting any record to validated knowledge.
