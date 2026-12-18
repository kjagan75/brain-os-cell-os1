# EN-001 — Progressive English learning (Levels 1–6)

A separate BRAIN-OS language-learning experiment. It does not import, modify, or execute the Thirukkural engine.

## Scope

1. Alphabet: 26 letters, vowel/consonant distinction and ordering.
2. Word formation: learn inflection patterns from paired examples.
3. Vocabulary: lexical categories and short meanings.
4. Sentences: infer the dominant subject–verb–object order from role-labelled examples.
5. Grammar: apply learned past, third-person present and future forms.
6. Paragraphs: compose a short paragraph from supplied propositions using learned sentence and inflection patterns.

## Run

```sh
npm install --prefix e0041p --no-audit --no-fund
node --test english-learning/test/*.test.mjs
node english-learning/run.mjs
```

The runner writes to the shared E004.1P SQLite knowledge store at `.brain-os/english-learning.sqlite` by default. Override with `BRAIN_OS_ENGLISH_DB`.

## Scientific boundaries

- The training corpus is a small, explicit, labelled teaching set; it is not autonomous discovery from raw text.
- The held-out checks test composition and transfer to new combinations, but the lexical coverage is intentionally small.
- The paragraph writer composes from supplied propositions. It does not yet independently invent or fact-check school-related knowledge.
- This is a deterministic language-learning prototype, not evidence of general English competence or AGI.
- Level 7 essay writing is deliberately outside this milestone.
- SQLite persistence records hypotheses and provenance; it does not convert the claims into verified facts.
