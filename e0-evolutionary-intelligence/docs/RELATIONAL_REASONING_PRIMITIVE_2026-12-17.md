# E0 relational-composition reasoning primitive — 2026-12-17

## Objective

Move beyond isolated fact recall with the smallest auditable reasoning operation: compose two stored relations that share an intermediate entity.

Given:
- `A --r--> B`
- `B --r--> C`

derive:
- `A --r2--> C`

The relation names and composition rule are explicit inputs. The implementation is a bounded symbolic inference primitive, not a learned rule, natural-language reasoner, causal model, or general reasoning engine.

## Contract

- Every premise is a `KnowledgeFact` with subject, relation, object, unique evidence identifier and confidence.
- The function composes only facts matching the requested input relation.
- The output retains both premise evidence identifiers.
- Derived confidence is the minimum premise confidence. This is a conservative bottleneck heuristic, not a calibrated probability and not an independence assumption.
- A derivation is emitted only when its confidence meets the caller's threshold.
- The current operation composes exactly two supplied premises; it does not recursively feed inferred facts back into itself.
- No path means no derived fact. No external data or hidden knowledge is used.
- Repeated proofs for the same subject/object pair retain the strongest bottleneck confidence.
- The operation is deterministic and has no side effects.

## Validation cases

1. A two-edge path produces the expected derived relation.
2. The same relation pattern works with previously unseen entity labels (a minimal structural-transfer check).
3. Disconnected facts do not produce a result.
4. Wrong relation types are ignored.
5. Confidence thresholds are enforced.
6. Evidence identifiers are preserved and must be unique.
7. Invalid confidence, empty fields and invalid rule parameters fail closed.
8. Results are deterministic under input reordering.

## What this does and does not establish

If the tests pass, E0 has a small, testable relational-composition primitive that can derive a new relation from two stored premises and expose its provenance. It does not show that the system discovered the composition rule, learned relation semantics, transferred knowledge from real experience, or solved an open-ended task.

## Next validation increment

Connect this primitive to a SQLite-backed fact store and evaluate direct recall versus two-hop inference on held-out entity names and graph structures. Keep inference rules explicit and versioned. Test missing-premise behaviour, contradictory facts, cycles, provenance, restart persistence and leakage controls before considering any connection to the autonomous learning loop.
