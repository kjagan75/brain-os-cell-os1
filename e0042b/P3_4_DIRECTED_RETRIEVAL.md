# P3.4 — Direction-Aware Associative Retrieval

## Purpose
P3.4 corrects graph traversal so relation direction is respected. The retriever previously treated every relation as undirected, which could reverse causal and other directional claims.

## Traversal policy
- `associated_with` and `contradicts` are traversed symmetrically.
- All other relation types are traversed from the stored `from` endpoint to the stored `to` endpoint only.
- Each returned path step records `traversal: "forward"` or `traversal: "reverse"`, so callers can inspect whether a symmetric edge was followed backwards.
- Relation status filtering, hop limits, evidence references and provenance remain intact.

The `from` and `to` fields are authoritative. For example, a `causes` edge from A to B means A causes B; it does not mean B causes A.

## Validation
Tests verify forward-only causal traversal, symmetric association and contradiction traversal, reverse path labelling, and multi-hop direction preservation.

## Scope limits
This remains deterministic lexical retrieval over explicitly stored relations. It does not infer causality or prove that a stored relation is true.
