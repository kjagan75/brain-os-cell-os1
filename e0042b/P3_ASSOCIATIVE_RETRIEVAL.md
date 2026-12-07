# P3 — Associative Knowledge Retrieval

## Purpose
P3 adds the first retrieval capability over the shared E004.2B knowledge classification model. It is a reusable BRAIN-OS capability, not a Thirukkural-only or translation-specific component.

## Implemented API
`AssociativeKnowledgeRetriever({ classification })` accepts the existing backend-neutral `KnowledgeClassification` interface.

`search(query, options)` returns:
- Direct matches ranked by deterministic Unicode-aware token overlap.
- A transparent score breakdown: content-token matches and tag-token matches.
- Related records reached through explicit E004.2B semantic relations.
- Relation paths retaining relation type, status, confidence, provenance and evidence references.

Default ranking assigns 1 point per matching content token and 0.5 points per matching tag token. Equal scores are ordered by stable record ID. Relation expansion is bounded to five hops and supports explicit inclusion of proposed or validated relations. Rejected relations are never traversed.

Tokenisation retains Unicode letters, combining marks and numbers, so Tamil pulli marks are not discarded during matching.

## What this demonstrates
- Shared E004.2B knowledge can be retrieved from a query without creating a domain-specific engine.
- Tamil and English Unicode tokens can be matched using the same retrieval path.
- Existing semantic links can expand a direct match into connected knowledge.
- Returned paths preserve the evidence and provenance attached to each relation.

## Explicit limitations
- This is lexical retrieval, not embedding/vector search or semantic understanding.
- No automatic relation discovery, natural-language classification, inference, translation or answer generation is implemented.
- Relation expansion follows caller-supplied relations; it does not establish that a proposed relation is true.
- The retriever consumes the in-memory E004.2B classification interface. P2 persists accepted knowledge records, but durable semantic-relation persistence and automatic hydration of relations are not part of this slice.
- A query that uses synonyms or paraphrases not present in the records may return no match.

## Validation
Run:

```sh
node --test e0042b/test/*.test.mjs
```

Tests cover deterministic ranking, tag signals, relation expansion, provenance/evidence retention, proposed-relation filtering, Tamil Unicode token retrieval, input validation and stable tie-breaking.
