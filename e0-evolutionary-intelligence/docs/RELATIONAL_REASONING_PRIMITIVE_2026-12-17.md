# E0 relational-composition reasoning and persistence — 2026-12-17

## Objective

Compose two stored relations that share an intermediate entity:

- `A --r--> B`
- `B --r--> C`
- derive `A --r2--> C`

The relation names and rule are explicit inputs. This is bounded symbolic composition, not a learned rule or general reasoner.

## Reasoning contract

- Premises are asserted `KnowledgeFact` values with subject, relation, object, unique evidence identifier and confidence.
- Both premise evidence IDs are retained.
- Derived confidence is the minimum premise confidence. This is a bottleneck heuristic, not a calibrated probability.
- Only exactly two supplied asserted premises are composed. Inferred facts are not recursively reused.
- No path means no conclusion; the operation is deterministic and side-effect free.

## SQLite persistence increment

Module: `e0_foundation.relational_memory.RelationalMemory`.

Tables:
- `asserted_facts`: append-only observations keyed by unique `evidence_id`.
- `derived_facts`: inferred conclusions keyed by conclusion, premise pair and rule version. Both premise IDs are foreign keys to asserted facts.

Rule version: `two_edge_relation_composition/v1`.

Behaviour:
- Adding a duplicate evidence ID fails with a SQLite integrity error; existing evidence is not overwritten.
- Contradictory assertions are retained as separate records. The store does not invent a truth-resolution policy.
- Derivation runs only over asserted facts and writes proof records in a SQLite transaction.
- Repeating the same derivation is idempotent.
- Derived records retain exact premise identifiers, confidence and rule version.
- Reopening the database restores both asserted facts and proof records.
- There is no deletion or mutation API in this initial append-only store.

## Test coverage added

The dedicated relational-memory tests cover:
1. Asserted fact persistence across store reinitialisation and direct recall.
2. Two-hop inference and persisted premise/rule provenance.
3. Idempotent repeated derivation.
4. Duplicate evidence ID rejection without overwriting the original fact.
5. Preservation of contradictory assertions.
6. No recursive use of derived facts as asserted premises.
7. Cycles do not produce a self-relation under the current rule.
8. Confidence thresholds and missing-premise behaviour.
9. Invalid input rejection.

## Limits and next gates

This is not yet integrated into the live autonomous agent or its existing `ExperienceMemory` database. It does not learn relation semantics, discover composition rules, resolve contradictory claims, infer causality, or demonstrate open-world reasoning.

Next evaluation should compare direct recall with two-hop inference on held-out graph structures and renamed entities, then test noise, competing paths, evidence quality and confidence calibration. Keep the inference rule explicit and versioned. Do not connect this to autonomous goal execution until the held-out tests demonstrate reliable behaviour.


## Competing-path behaviour

The store now has an explicit regression test for a branch point: when one asserted path reaches two different endpoints, both valid derived conclusions are retained. The implementation does not invent a ranking or collapse semantically ambiguous outcomes into one answer. A future selection layer would need additional evidence or a separately validated decision rule.
