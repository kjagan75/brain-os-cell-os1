# E4–E7 Layered English Learning Integration

This experiment connects English learning to the existing E004.1P SQLite knowledge store and E004.2B classified retrieval adapter.

## Training layers

1. **Letters:** learn vowel/consonant labels from a small teaching set; test unseen and unknown symbols.
2. **Vocabulary:** learn noun/verb/adjective labels; test a known word and an unseen word.
3. **Sentence structure:** infer a consistent S/V/O role order from labelled examples and compose a new combination.
4. **Tense:** retain observed base/past pairs and infer a bounded regular `-ed` pattern; preserve abstention for unsupported verbs.
5. **School knowledge:** persist short propositions as evidence-linked knowledge records and retrieve them by topic.
6. **Composition:** combine stored propositions through a deterministic language realiser. The school essay is generated without supplying the finished sentences to the writer.
7. **Metacognitive boundary:** confidence and abstention checks are present. This does not claim a new E7 architecture or E7 acceptance; E7 remains limited to its previously authorised review/corrective scope.

## Validation

Run:

```sh
npm install --prefix e0041p --no-audit --no-fund
node --test e4-e7-english/test/*.test.mjs
node e4-e7-english/run-demo.mjs
```

Tests cover each layer, held-out composition, unsupported-input abstention, malformed training examples, SQLite restart and a 100-word school essay generated from persisted propositions. The demo emits a JSON report with training counts, held-out checks, generated essay, evidence record IDs and persistence revisions.

## Scientific and architectural limitations

- The teaching examples and school propositions are a declared, bounded training fixture, not facts discovered independently from the internet or a child/user.
- Labels are supplied for the training examples. This is supervised learning and rule induction, not autonomous language acquisition from raw text.
- The vocabulary and grammar coverage is narrow. Regular past-tense generalisation is deliberately bounded and does not cover spelling changes or irregular verbs not explicitly learned.
- The essay realiser is deterministic and template-based. It composes from stored propositions and can repeat them to meet the requested length; it is not open-ended writing, factual verification, or general English competence.
- Passing tests proves only this bounded implementation and test suite. It does not prove AGI, broad reasoning, or milestone closure.
- E5/E6 are represented here by bounded abstraction and composition interfaces over the E4 store; this branch does not claim that the separate E005/E006 research programmes are fully integrated.
- E7 is not expanded beyond the authorised governance boundary. Independent review is still required for milestone acceptance.

## Acceptance gates

1. Focused tests pass on the exact branch head.
2. Review generated JSON and verify that the essay's evidence IDs resolve to the persisted propositions.
3. Independently review architecture, generalisation, leakage, essay quality, confidence calibration and restart behaviour.
4. Correct findings and rerun the exact-head suite.
5. No merge is authorised by this experiment.
