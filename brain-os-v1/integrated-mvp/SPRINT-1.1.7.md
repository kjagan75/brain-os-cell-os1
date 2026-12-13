# Sprint 1.1.7 — Relational World Model Expansion

## Status
Initial architecture slice implemented on `agi/relational-world-model-expansion`, stacked on PR #141. Draft until integration, cross-rule benchmark and exact-head CI evidence are complete. No dependency PR is merged.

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

## Phase B — integration (pending)
- Connect the relational observation model to the BrainOS decision/learning loop without bypassing the Sprint 1.1.6 local-transition isolation.
- Shared relational predictions must remain one-step until the observation model has passed validation.
- Any future multi-step rollout must consume predicted complete observations, never position-only synthetic states.
- Add stale-observation leakage tests: predicted observations must be invalidated when an intervening real observation changes the relevant entity/relation/constraint state.

## CI wiring
- Updated the parent branch's BRAIN-OS CI pull-request base-branch allowlist so this stacked PR receives the integrated Key-Lock test job.
- Exact-head CI is still required; no test result is claimed until GitHub reports completion.

## Phase C — task-rule and topology diversity (pending)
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
