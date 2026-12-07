# General Tamil Language Engine — TLI-001

## Goal
Build reusable Tamil language capability before specialising in Thirukkural.

## Implemented in this prototype
- Explicit Tamil lexicon for a small set of pronouns, nouns, adverbs, question words and inflected verbs.
- Token-level lexical categorisation.
- A limited set of subject + optional object/location + verb (SOV) translation rules.
- A narrow "where" question rule.
- Past and present verb-form entries for selected verbs.
- Unknown-word detection and safe partial/analysis-only responses.

## What this is not
- It is not a model trained on Tamil corpora.
- It is not a complete Tamil grammar or morphology engine.
- It does not translate arbitrary Tamil sentences.
- It does not yet support compound/complex sentences, sandhi, agreement rules broadly, dialects, colloquial speech, ambiguity resolution or reliable free-form translation.

## Design direction
1. Corpus and licensing review.
2. Unicode-aware tokenizer and orthographic normalisation.
3. Morphological analyser: stems, tense, person, number, case and suffixes.
4. Lexicon with provenance and multiple senses.
5. Dependency/constituency parsing for Tamil SOV and flexible word order.
6. Compositional semantic representation.
7. English generation with tense, agreement and natural word order.
8. Held-out evaluation with native Tamil reviewers.
9. Only then consider statistical/neural models as optional replaceable adapters.

## Run tests
```bash
npm test
```
