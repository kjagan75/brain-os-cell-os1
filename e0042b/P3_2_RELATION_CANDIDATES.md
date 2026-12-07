# P3.2 — Reviewable Relation Candidate Discovery

## Purpose
P3.2 adds a deterministic candidate generator to the shared E004.2B knowledge layer. It identifies record pairs with configurable shared-tag or shared-token overlap and emits proposed `associated_with` relations.

## Safety and semantics
- Every generated relation has status `proposed`; discovery never changes the graph.
- Candidates carry a heuristic score, a bounded heuristic confidence field, source provenance and the union of source evidence references.
- The score is a lexical/tag similarity signal, not a probability or proof of a semantic relationship.
- Existing associations are not proposed again, including rejected associations.
- Refuted and superseded records are excluded.
- A caller must explicitly add a candidate to the classification or persistence layer. It remains proposed until separately reviewed and validated.

## API
```js
const generator = new KnowledgeRelationCandidateGenerator({ classification });
const candidates = generator.discover({
  minSharedTags: 1,
  minSharedTokens: 2,
  minScore: 0.15,
  limit: 100
});
```

The generated candidate has the same relation fields consumed by E004.2B and the SQLite relation store, plus `score` and `signals` for review.

## Limitations
This is deterministic lexical and tag overlap. It does not understand meaning, discover causal relationships, learn embeddings, validate claims, or provide general language translation. It must not be described as autonomous semantic learning.

## Validation
`npm --prefix e0042b test` runs the candidate discovery tests with the existing E004.2B suite. The integrated CI also runs the root regression suite.
