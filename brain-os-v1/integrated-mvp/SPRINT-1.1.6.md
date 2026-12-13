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
