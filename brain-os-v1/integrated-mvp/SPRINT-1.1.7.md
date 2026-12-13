# Sprint 1.1.7 — Relational World Model Expansion

## Status
Phases A and B implemented on `agi/relational-world-model-expansion`, stacked on PR #141. Exact-head CI passed on commit `0aeae6b7b2dc6b7502ebdf4051852cc2c544ae8d` (workflow run [#49157348782](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49157348782)). PR #142 remains draft and unmerged. No dependency PR is merged.

## Objective
Expand the learned world model from movement/goal-relative action effects into a structured representation of objects, relationships, constraints and changing environment state. Establish a validated observation-prediction contract before shared knowledge can support multi-step planning.

## Architecture contract
1. A relational observation contains entities (typed objects with attributes), typed directed relations, explicit constraints and environment state.
2. Entity identifiers are referential only. They are resolved to canonical indices and excluded from learned features.
3. The canonical representation is deterministic and order-stable; relations and constraints are retained, not collapsed into goal distance.
4. The observation model predicts a complete next relational observation for a state-action pair. It may only predict outcomes that have been observed.
5. Validation is separate from training. A state-action prediction becomes eligible as a future rollout observation only after at least three independent validation outcomes and >=95% observed accuracy. Until that gate is met, shared predictions remain one-step priors.
6. Conflicting observed outcomes are rejected rather than silently averaged into a deterministic model.
7. Frozen models reject writes; snapshots preserve learned rows, validation evidence and freeze state.

## Phase A delivered
- Added `src/relational-world-model.mjs`.
- Added canonical relational encoding for objects, relations, constraints and environment-state changes.
- Added complete-observation one-step model, independent validation counters, eligibility gate, freeze/snapshot/restore.
- Added tests for identifier invariance, relational/state sensitivity, prediction validation, conflict detection, malformed input and persistence.

## Phase B delivered and verified
- Integrated relational observation, learning, validation and planning into BrainOS.
- Multi-step plans chain only complete observations whose individual transitions pass the validation gate.
- Plans are bound to a real-observation key and revision; every new real observation invalidates prior plans.
- Actual-vs-predicted observation confirmation rejects mismatches and requires replanning.
- Tests cover validated two-step planning, unvalidated-prior rejection, stale roots, observation mismatch and SQLite restart.
- Existing episode-local coordinate planner remains separate and unchanged.
- Updated the parent branch's BRAIN-OS CI pull-request base-branch allowlist so this stacked PR receives integrated Key-Lock validation.

### Exact-head CI evidence
- Workflow run: [#49157348782](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49157348782)
- Tested head: `0aeae6b7b2dc6b7502ebdf4051852cc2c544ae8d`
- Sprint 1 integrated learning loop: success.
- Integrated Key-Lock cognitive MVP: success, including unit/restart tests, held-out policy benchmark, clean-database end-to-end episode and Sprint 1.1.6 transfer experiment.
- Shared-core and active-milestone validation: success, including planner, cognitive-cycle, persistent-memory, recovery, SQLite startup and baseline benchmark checks.
- Optional evidence jobs were skipped as configured; no required job failed.

## Phase C — task-rule and topology diversity (next)
- Add task variants that alter object relations and constraints, not just coordinate seeds.
- Candidate Key-Lock variants: key opens door; switch opens door; door opens only while a pressure plate is occupied; movable blocker must be displaced before crossing.
- Training, validation and test manifests must be pairwise disjoint by full task signature (geometry + objects + rules + constraints), not seed alone.
- Freeze model and policy before opening untouched test partition.
- Compare frozen transfer, adaptive transfer and cold-start on paired tasks with equal action budgets.
- Report task success, actions, one-step observation accuracy, calibration, rollout validity/leakage, confidence intervals, writes and restart hash.

## Scientific gates
- Do not claim multi-step shared planning until complete-observation predictions are validated on held-out outcomes and stale-observation tests pass.
- Do not claim cross-rule transfer until at least two held-out rule families are evaluated without training or validation leakage.
- Keep the existing 1.1.6 Key-Lock result as a separate baseline; do not pool it with this sprint.
- Negative results are retained. No test-set tuning.
- No AGI, language, robotics or general-domain claim from this benchmark.

## Acceptance criteria
- Relational representation tests cover entities, typed relations, constraints and state changes.
- Observation model is connected to BrainOS with explicit one-step/multi-step eligibility checks.
- Stale observation cannot be reused after a relevant real-world state change.
- Training/validation/test task signatures are pairwise disjoint and include different rule families.
- Frozen-transfer, adaptive and cold-start paired evaluation produces raw per-task results and 95% intervals.
- Restart preserves model and validation evidence exactly.
- Existing Key-Lock, Sprint 1, shared-core and repository regression suites pass.
