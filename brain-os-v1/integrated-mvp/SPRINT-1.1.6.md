# Sprint 1.1.6 — Cross-layout learning and transfer

## Status
Specification and implementation contract. Branch is stacked on Sprint 1.1.5 (PR #140); no dependency PR is merged. Do not merge this stack without explicit review.

## Evidence gate carried forward
Sprint 1.1.5 exact-head run #49149057754 passed its required core jobs. Its retained Key-Lock benchmark reports 20 held-out seeds (300–319), 100-action budget, 100% success for learned and shortest-path policies, 5% for random, mean actions 21.4 learned, 20.8 shortest-path, and 16.5 after restart. Thus learned planning has not demonstrated lower mean action count than shortest path. The unit test asserts 20 unique held-out layout signatures and 10 unique baseline signatures. The retained benchmark JSON contains per-seed outcomes but not the signatures themselves; CI's uniqueness assertion is the evidence for coordinate-layout diversity.

This is evidence of within-task model learning and restart reuse, not cross-layout transfer. The prior 5-layout result remains historical and must not be pooled with this corrected run.

## Objective
Determine whether action-conditioned knowledge learned on a set of Key-Lock layouts transfers to genuinely unseen layouts without leaking layout-specific maps, coordinates, or test experience.

## Core hypothesis
A compact, relational state representation can reuse transition knowledge across layouts: relative relations (agent-to-key, key-to-door, door-to-goal), action direction in the local frame, door-lock state, and observed obstacle/edge relations. The shared model should predict useful action consequences on held-out layouts before any test-layout training.

## Experimental conditions
1. **Transfer-frozen (primary):** train shared representation and action-conditioned transition model on training layouts only; freeze all learned parameters and memory before testing. No test-layout updates.
2. **Transfer-adaptive (secondary):** same initial model, then allow online updates during test episodes. Report separately; never combine with frozen results.
3. **Cold-start learner:** same learner and action budget, but no cross-layout training experience.
4. **Shortest-path/oracle baseline:** conventional planner with the current layout's observable map; report as a strong task-specific reference, not as a learning competitor with equal information.
5. **Random baseline:** same action budget and observation interface as the learner.

## Data partition and leakage controls
- Generate deterministic layout signatures from full observable geometry and task-object placement, not seed labels alone.
- Training seeds: 1000–1099 (100 layouts).
- Validation seeds: 2000–2029 (30 layouts), used only for model selection.
- Untouched test seeds: 3000–3049 (50 layouts).
- Assert pairwise disjoint signatures across all three partitions and uniqueness within each partition.
- Freeze configuration, representation, model parameters, thresholds and policy before opening test results.
- Test layout maps and transitions must not be preloaded into the learner's shared store. The primary frozen condition may receive only current partial observations.
- Do not use absolute coordinates or seed-derived features in the shared representation. Keep any local map strictly episode-scoped.
- Persist the frozen model artifact with a content hash and record it in every test report.

## Evaluation protocol
- Equal maximum budget: 100 actions per episode; identical start/goal and observation rules within each paired test layout.
- Run all five conditions on the same 50 held-out layouts where applicable; record per-layout paired outcomes.
- Record success, actions to goal, timeout, collisions/invalid actions, model prediction accuracy and calibration, model-driven decision fraction, information gained, and wall-clock/runtime/memory.
- Evaluate one-step action-conditioned prediction accuracy and multi-step rollout error at horizons 1, 3 and 5, using only observations available to the policy.
- Report mean, median, standard deviation, 95% confidence intervals, success-rate intervals, and paired per-layout differences (bootstrap CI or a justified paired method).
- Report transfer gap: frozen-transfer performance minus cold-start performance. Report adaptation gain separately.
- A claim of transfer requires frozen-transfer to outperform cold-start on pre-registered primary metrics, with paired uncertainty intervals excluding zero, while maintaining calibration and no leakage.
- A claim of planning superiority additionally requires a statistically supported improvement over shortest-path on a fair-information comparison. Otherwise report parity or deficit.
- Retain raw per-layout JSON, aggregate report, model hash, partition signatures, and test logs as CI artifacts.

## Implementation work
1. Add a layout-signature/partition generator with deterministic manifests and explicit disjointness checks.
2. Add a relational/egocentric feature encoder; document each feature and prove it is invariant to translation and valid rotation/reflection transforms where applicable.
3. Add a shared action-conditioned transition model trained across layouts, separate from episode-local map/transition memory.
4. Add frozen inference mode that rejects writes and fails if a test-layout observation is inserted into training memory.
5. Add a separate adaptive mode with auditable update counters.
6. Add benchmark runner for paired conditions, prediction horizons, metrics and artifact output.
7. Add restart test proving model hash and frozen predictions are identical after SQLite close/reopen.
8. Add regression tests proving no cross-layout map leakage and no training/validation/test signature overlap.
9. Keep existing Sprint 1.1.5 behaviour and historical artifacts unchanged.

## Acceptance criteria
- 100 unique training, 30 unique validation, and 50 unique test layouts; all signatures pairwise disjoint.
- Test seed/layout manifest is generated before model freeze and is included in evidence.
- Frozen transfer test runs with zero test-layout writes and zero test-layout preloaded maps/transitions.
- Restart preserves identical frozen model hash and predictions.
- Raw paired per-layout results and uncertainty intervals are retained.
- All existing integrated Key-Lock, Sprint 1, shared-core and repository regression tests pass.
- If the frozen model does not beat cold-start with supported paired evidence, the result is a valid negative finding; do not tune against the test set. Create a new experiment/version if a new hypothesis is needed.

## Non-goals
- No arbitrary maze topology, new task domain, language reasoning or robotics claim in this sprint.
- No changes to the E005 knowledge-improvement estimator or its evidence.
- No claim of AGI or human-level general intelligence.

## Phase 2 implementation and first measured result

### Implementation delivered
- Connected `SharedTransitionModel` to `BrainOS.predict`, `learn`, decision-time multi-step model search and SQLite persistence.
- Shared model features are egocentric and rotation-normalised: goal-relative frame, local front/right/back/left tile classes, action-relative action index and action-relative transition outcome. Absolute coordinates, seed and world ID are excluded.
- Frozen shared-model writes are rejected; episode-local map/transition learning remains available during a frozen-transfer episode.
- Added deterministic generator and test for 100 training, 30 validation and 50 held-out layouts, with 180 unique signatures and pairwise disjoint partitions.
- Added paired frozen-transfer, adaptive-transfer and per-layout cold-start runs; retained raw rows, signatures, model hash and restart check as a CI artifact.

### Exact-head CI evidence
Run: [#49152486789](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49152486789), branch head `59428cce22344dfa022d20d8a74e9e1d0699e4b9`.
- Integrated Key-Lock suite: 8/8 tests passed.
- Shared-core validation: passed.
- Cross-layout experiment completed and artifact `brain-os-cross-layout-transfer` (ID 16692298173) uploaded.
- Sprint 1 integrated learning loop was still running when this report was prepared; this run is not yet a full-workflow green result.

### 100/30/50 benchmark results — first integrated version
- Partition integrity: 100/30/50 layouts, 180 unique signatures, pairwise disjoint.
- Shared model: 567 relational state-action entries; 7,230 training updates.
- Test episodes (same 50 layouts):
  - Frozen transfer: 29/50 successes (58%); mean 55.64 actions, 95% CI [44.53, 66.75].
  - Adaptive transfer: 27/50 successes (54%); mean 58.18 actions, 95% CI [47.05, 69.31].
  - Cold-start: 50/50 successes (100%); mean 29.32 actions, 95% CI [23.42, 35.22].
- Wilson 95% intervals for success: frozen [44.2%, 70.6%], adaptive [40.4%, 67.0%], cold-start [92.9%, 100%].
- Paired action difference (transfer minus cold-start): +26.32 actions, bootstrap 95% CI [+16.02, +36.86].
- Paired success-rate difference (frozen minus cold-start): -42 percentage points, bootstrap 95% CI [-56, -28] points.
- Adaptive minus frozen paired action difference: +2.54 actions, 95% CI [-8.82, +14.18]; paired success difference -4 points, 95% CI [-18, +10] points.
- Frozen test writes: 0. Adaptive test writes: 2,909.
- Frozen model SHA-256: `bcf71736bd4ce4cdb308bfda5a712b8d41ea9337bc4d36e7b9036f2460abe437`; SHA-256 after SQLite close/reopen was identical.

### Interpretation and next engineering gate
This is a valid negative result for the current shared-model policy: frozen transfer is materially worse than cold-start, and adaptive learning does not recover the gap. The benchmark does **not** support a cross-layout performance improvement claim.

The first version's supported one-step predictions were recorded as correct, but that did not translate into successful planning. The current multi-step search constructs simulated future states from the original partial observation; those future observations are not actually available. Before another transfer claim, the planner must separate:
1. real episode-local transitions, which may support multi-step rollouts; and
2. shared relational predictions, which may only guide a one-step action until a learned observation model can generate valid future observations.

Keep this run as the immutable v1 baseline. Do not tune against these 50 test layouts. Implement the corrected rollout contract as a new benchmark version, then use a fresh, untouched test partition for any confirmatory result.

## Phase 3 — Corrected planning contract and confirmatory evaluation

### Frozen design contract
1. Episode-local transition memory is keyed by world identity, absolute local state and action. It may support multi-step rollouts only when every simulated edge is an observed transition from that same episode-local world.
2. Shared relational transitions are keyed by the invariant relational representation and action in the goal-relative frame. They may contribute a one-step action prior only; they are never traversed recursively by the multi-step planner.
3. Shared predictions do not synthesize future visible cells, hidden obstacles, door state or future observations.
4. Episode-local map and transition memory remain isolated by world identity. A transition from another world cannot enter a local rollout.
5. Frozen transfer blocks writes to shared memory while still permitting current-episode local mapping and transition learning.

### Regression tests added
- Shared-only prediction cannot be chained into a multi-step plan.
- Shared-only knowledge may select a one-step prior with planning horizon exactly one.
- Multi-step plans can be formed from two observed transitions in the same episode-local world.
- Transitions keyed to a different world identity cannot leak into the current plan.

### Confirmatory evaluation protocol
- Keep the 100 training and 30 validation partitions unchanged.
- Replace the prior test partition with a fresh 50-layout test partition starting from seed 4000; generator skips any signature collision with training/validation.
- Freeze the corrected planning contract before opening the new test partition.
- Run frozen transfer, adaptive transfer and cold-start on identical test layouts with a 100-action budget.
- Report paired per-layout action and success differences, bootstrap 95% confidence intervals, Wilson success intervals, zero frozen shared writes and SQLite restart hash equivalence.
- Retain partition signatures and every per-layout result in the CI artifact.

### Acceptance and interpretation
- All 100/30/50 signatures are unique and pairwise disjoint.
- No shared-model multi-step rollout is permitted; only episode-local observed transitions support multi-step paths.
- Frozen shared writes remain zero during the confirmatory test.
- SQLite restart must preserve the frozen model hash.
- The prior v1 negative result remains immutable. Any v2 result is a separate confirmatory experiment. No test-set tuning.
- Cross-layout transfer is supported only if frozen transfer beats cold-start on pre-registered paired metrics with confidence intervals excluding zero; otherwise retain the negative finding.
### Phase 3 protocol audit and v3 confirmatory correction
The first phase-3 run used a fresh 4000-series test partition and showed 50/50 frozen-transfer success with a paired action improvement over cold-start. During artifact audit, a validation leakage defect was found: validation episodes had updated the trainer before freeze. That result is exploratory only and is not accepted as confirmatory evidence.

Corrected protocol:
- Train shared parameters on the 100 training layouts only, then freeze and hash the model.
- Evaluate validation on a separate SQLite copy of the training checkpoint with shared writes frozen and episode-local maps/transitions cleared. Require zero validation shared writes.
- Evaluate frozen transfer, adaptive transfer and cold-start on a new untouched 5000-series 50-layout test partition. The previously inspected 4000-series layouts are not reused.
- Record shared-prior decision counts separately from episode-local multi-step planning counts.
- Fail the benchmark if either validation or frozen test performs any shared-model writes; verify model hash after SQLite restart.
- Report paired action and success differences with bootstrap intervals and Wilson success-rate intervals.
### Phase 3 v3 confirmatory results
Exact-head run: [GitHub Actions #49154425899](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49154425899), commit `51b935d747d37705215a62d39ec8737034c6716a`.
- Partitions: 100 training / 30 validation / 50 test; 180 unique pairwise-disjoint signatures. Test seed range begins at 5000.
- Validation used an isolated frozen copy; validation shared-model writes: 0.
- Frozen transfer: 50/50 success; mean 15.84 actions, 95% CI [12.44, 19.24].
- Adaptive transfer: 50/50; mean 14.88 actions, 95% CI [12.27, 17.49].
- Cold-start: 50/50; mean 22.68 actions, 95% CI [20.52, 24.84].
- Paired frozen-minus-cold action difference: -6.84 actions, bootstrap 95% CI [-10.68, -2.56]. Paired success-rate difference: 0 because all three conditions solved all 50 layouts.
- Frozen model supported a mean 14.6 predictions per episode with 100% observed accuracy; shared one-step prior selected a mean 5.02 decisions per episode. Episode-local multi-step planning decisions averaged 0 on the unseen test layouts.
- Frozen shared test writes: 0; adaptive shared test writes: 744.
- Frozen model SHA-256: `d3bec21230be03008d9cc8f549aa345ab38e771f2ccc7966883c27644e23c0b4`; restart hash identical.
- Retained evidence artifact: [brain-os-cross-layout-transfer, run #49154425899](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49154425899/artifacts/16691914730).

Interpretation: the v3 result supports a useful transfer benefit from shared one-step relational action priors on this Key-Lock layout family. It does not show shared-model multi-step planning, arbitrary topology transfer, cross-domain transfer, or AGI. The 4000-series result remains exploratory and excluded because validation had contaminated the trainer in that earlier protocol.