# E0 daily engineering report — 2026-12-17

## Scope and guardrails

Independent Python prototype under `e0-evolutionary-intelligence/` on branch `e0-evolutionary-intelligence`. No existing BRAIN-OS/NLCI implementation code is imported, reused or modified. PR #265 remains draft and unmerged; no changes to `main`.

## Latest prior validation evidence

- The rerun of E0 validation run #130 completed successfully on Python 3.12.
- **50 tests passed in 14.59 seconds**.
- The deterministic CLI demonstration completed and the `e0-validation-evidence` artifact uploaded (artifact ID `17089695739`).
- Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49915766475
- Artifact: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49915766475/artifacts/17089695739
- The latest task-selection robustness matrix covers seven synthetic scenarios, six candidate/control policies and 32 paired seeds per policy/scenario. Results remain simulator-specific. No task-selection policy is promoted or connected to the live agent.
- In the utility-cost comparison, the utility-weighted information-gain candidate did not establish a robust advantage over both simple controls. The candidate remains experimental; no policy promotion is justified.

## New increment — bounded relational composition

Added:
- `src/e0_foundation/reasoning.py`: immutable fact and derived-fact records plus a generic two-edge relation-composition operation.
- `tests/test_reasoning.py`: tests for two-hop composition, renamed-entity structural transfer, absent paths, relation filtering, confidence thresholding, provenance, duplicate evidence IDs, invalid inputs and deterministic proof selection.
- `docs/RELATIONAL_REASONING_PRIMITIVE_2026-12-17.md`: explicit contract, limits and next validation gates.
- Updated README to distinguish this experimental primitive from the live autonomous learning loop.

The composition rule is supplied by the caller. For facts `A --r--> B` and `B --r--> C`, the operation can derive `A --r2--> C`. The output retains both evidence IDs. Confidence is the minimum premise confidence, a bottleneck heuristic rather than a calibrated probability.

## Important limits

- This is explicit symbolic composition, not rule discovery or learned reasoning.
- It is not yet integrated with SQLite or the autonomous agent.
- The renamed-entity test checks structural reuse of a supplied rule, not broad semantic transfer.
- It does not resolve contradictory facts, handle open-world uncertainty, learn relation meanings, or establish general reasoning/AGI.

## Validation state

The prior 50-test run validates the code before this increment. The new reasoning tests and full suite have **not yet been run by GitHub Actions**. The branch push should trigger the E0 validation workflow; inspect its actual result before calling this increment validated.

## Next increment

If the new tests pass, implement a small SQLite-backed relational fact store and a held-out evaluation comparing direct fact lookup with two-hop inference over unseen entity labels/graph instances. Add restart persistence, missing-premise and contradiction tests, provenance checks, and strict separation between training facts and held-out queries. Keep the inference rule explicit and versioned; do not connect it to the live agent until the evaluation is credible.


---

## Follow-on implementation and validation — 2026-12-17

The sections above record the earlier state at the time they were written. The following increments have since been completed and validated.

### SQLite relational memory

- Added `src/e0_foundation/relational_memory.py`.
- Asserted facts are stored separately from derived proof records.
- Asserted evidence IDs are unique; duplicate IDs fail without overwriting prior evidence.
- Derived records retain both premise IDs, confidence and rule version `two_edge_relation_composition/v1`.
- Inference reads asserted facts only; derived facts are never promoted to premises.
- Contradictory assertions are retained; the store does not silently choose a winner.
- Repeated derivation is idempotent.
- Added atomic batch insertion using one SQLite transaction.
- Dedicated tests cover restart persistence, direct recall, inference provenance, duplicate IDs, contradictory assertions, cycles, confidence thresholds, no recursive inference and batch rollback.

### Held-out graph evaluation

- Added `src/e0_foundation/relational_evaluation.py` and `tests/test_relational_evaluation.py`.
- Added seeded held-out graph generation with opaque entity labels, shuffled facts, disconnected edges and wrong-relation negative cases.
- Added direct asserted-fact recall versus two-hop inference metrics.
- Exposed the evaluation in normal CLI JSON output.
- Evaluation design: 20 seeds, 8 positive and 8 negative queries per seed (160 positive and 160 negative queries).

### Latest validation evidence

Latest validated feature-branch head at this report update: `5f5277f5a3ac386778a0f23fad8aa15cc74ef575`.

- E0 push validation run #169: **85 tests passed in 22.86 seconds**; deterministic CLI demonstration and evidence upload succeeded.
  https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50005530248
- E0 pull-request validation: **85 tests passed in 19.91 seconds**; deterministic CLI demonstration and evidence upload succeeded.
  https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50005537728
- Evidence artifact from push run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50005530248/artifacts/17093516208

### Held-out result and interpretation

| Metric | Direct asserted recall | Two-hop inference |
|---|---:|---:|
| True positives | 0 | 160 |
| False positives | 0 | 0 |
| False negatives | 160 | 0 |
| True negatives | 160 | 160 |
| Precision | 0.00 | 1.00 |
| Recall | 0.00 | 1.00 |
| Specificity | 1.00 | 1.00 |
| F1 | 0.00 | 1.00 |

This shows that the explicitly supplied two-edge rule derives the intended relation for the narrow generated graph pattern, whereas direct target-relation recall cannot answer without an asserted target relation. It is not evidence that E0 learned the rule, understands relation semantics, resolves ambiguity or generalises to arbitrary real-world graphs. The generator is synthetic and deliberately aligned with the declared rule.

### Current boundaries and next gate

- Relational memory is separate from the live autonomous agent and its existing experience memory.
- The inference rule is supplied and versioned, not learned.
- Confidence remains a bottleneck heuristic, not a calibrated probability.
- No estimator, task-selection policy or relational reasoning capability has been promoted into live autonomous goal execution.
- PR #265 remains draft and unmerged. No changes to `main` or existing BRAIN-OS/NLCI implementation code.
- Next: broaden the graph evaluation with competing paths, ambiguous/contradictory observations, noisy premises and calibration of evidence confidence. Only then consider whether any relational reasoning integration is justified.


## Final follow-on check — competing paths and atomic batches

- Added `RelationalMemory.add_facts()` to insert a group of asserted facts in one SQLite transaction. If any evidence ID conflicts, the entire batch rolls back.
- The held-out evaluator now uses batch insertion to avoid repeated transaction overhead.
- Added regression tests for atomic rollback and preservation of multiple valid conclusions when a relation graph branches to competing endpoints.
- The engine deliberately retains both valid endpoints. It does not choose one without a separate, evidence-based disambiguation rule.

Latest head for this follow-on check: `a8c80ef58c9dcbc5ed5fe856cd19e13657c4ce20`.

- E0 push run #175: **86 tests passed**; CLI demo and evidence artifact succeeded.
  https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50005801005
- E0 pull-request run: **86 tests passed**; CLI demo and evidence artifact succeeded.
  https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50005809776
- Artifact: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50005809776/artifacts/17093835862

PR #265 remains draft and unmerged. No changes were made to `main` or existing BRAIN-OS/NLCI implementation code.
