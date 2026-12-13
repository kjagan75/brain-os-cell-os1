# Sprint 1.1.5-D — Estimator Promotion Review

Date: 2026-12-13

## Decision

**CONDITIONAL — DO NOT PROMOTE THE GOAL-RELATIVE CANDIDATE INTO THE PRODUCTION ESTIMATOR.**

The candidate has strong, independently replicated predictive results against the six-feature latent-quadratic ridge comparator. That is sufficient to retain it as a serious research candidate. It is not sufficient to replace the current production value estimator because the comparison is not yet against the actual selected production model, the candidate has no calibrated uncertainty/support interface, and it has not been evaluated in the action-selection loop.

No production code, estimator, planner, memory gate, or action-selection behavior is changed by this review.

## 1. Evidence reviewed

Exact code head: `b0679aeebb66d144ba76b19162477d9f261ff1b7`

Exact-head validation:
- BRAIN-OS CI run #49111925865: success. Sprint 1 integration tests, end-to-end restart experiment, evidence retention, and shared-core/active-milestone validation passed.
- E2E Research Validation run #49111925851: success; all eight E2E test jobs passed.
- Sprint 1 artifact: `brain-os-sprint1-evidence`, artifact ID `16675366689`, SHA-256 `750577451c0f3aa2483ff979dc59846eaf5c9c463aaaf1785e2ca36d795fcd5b`.
- Artifact JSON contains both `goalRelativeValidation` and `goalRelativeIndependentReplication`. The latter uses fresh seed partitions: training 18400–18431; same dynamics 18500–18523; changed dynamics 18600–18623; alternate observations 18700–18723. Partitions are disjoint; 80 steps/seed; horizon 6; gamma 0.85; 10,000 seed-level bootstrap resamples.

## 2. Candidate prediction evidence

Frozen candidate: 10-feature goal-relative per-action ridge, ridge 0.1. Comparator: six-feature latent-quadratic per-action ridge. Both are fit on the same training targets, with feature standardisation fitted on training rows only. Evaluation targets are six-step discounted cumulative goal-distance reductions under exploratory continuation.

Independent replication (24 seeds and 1,920 targets per condition):

| Condition | Metric | Goal-relative | Latent quadratic | Paired delta (candidate − baseline) | Seed-bootstrap 95% CI |
|---|---:|---:|---:|---:|---:|
| Same dynamics | MAE | 0.105602 | 0.125027 | -0.019424 | [-0.023066, -0.015849] |
| Same dynamics | RMSE | 0.133908 | 0.159089 | -0.025181 | [-0.029701, -0.020546] |
| Changed dynamics | MAE | 0.144105 | 0.176271 | -0.032166 | [-0.037543, -0.026756] |
| Changed dynamics | RMSE | 0.182162 | 0.226115 | -0.043953 | [-0.053007, -0.035968] |
| Alternate observations | MAE | 0.253832 | 0.303868 | -0.050036 | [-0.060958, -0.039357] |
| Alternate observations | RMSE | 0.346938 | 0.440338 | -0.093400 | [-0.119294, -0.069800] |

- Same-dynamics MAE wins: 24/24 seeds; RMSE wins: 23/24.
- Changed-dynamics MAE/RMSE wins: 24/24 each.
- Alternate-observation MAE wins: 23/24; RMSE wins: 24/24.
- All six paired 95% intervals are below zero.
- The corrected alternate-observation protocol computes the goal reference using the condition's own sensor mapping; a non-origin-goal regression test covers this correction.

**Interpretation:** strong evidence of lower prediction error than the latent-quadratic ridge comparator in this synthetic finite-horizon task, including the corrected alternate-observation condition. These are seed-level paired prediction results, not policy outcomes.

## 3. Why promotion is not yet justified

### 3.1 The baseline is not the selected production estimator

The C/C.1 representation experiment compares goal-relative ridge against latent-quadratic ridge. The existing multi-step action-value pipeline selected a **local-kernel estimator**, not latent-quadratic ridge:

- Model-selection MAE: local kernel 0.128854; quadratic ridge 0.130778.
- The local-kernel model was selected for the existing action-value path.
- Therefore C.1 does not establish that goal-relative ridge beats the actual selected production estimator. It establishes superiority over one comparator.

This is the most important comparison gap.

### 3.2 Candidate uncertainty and support are not promotion-ready

The goal-relative validation model currently returns a point prediction. It does not expose a validated, calibrated uncertainty estimate, local effective support, nearest-state distance, or a conservative unsupported-state fallback equivalent to the production estimator interface.

By contrast, the existing multi-step estimator has explicit support diagnostics and a separate uncertainty calibration step. That calibration required a multiplier of 9.903114 to reach 89.90% empirical coverage against a 90% target on 960/960 supported calibration samples. This is a warning that nominal uncertainty was materially under-scaled; a new model must be calibrated independently rather than inheriting the old multiplier.

### 3.3 Better prediction has not demonstrated better action selection

The C.1 candidate is evaluation-only. It is not used by the policy, memory gate, or planner, and no equal-budget candidate-vs-production policy comparison was run.

The retained production-path result remains a negative promotion signal:
- On the 30-episode same-dynamics test, the current calibrated gate proposed 144 memory changes and accepted 0.
- Gated policy and model-only both achieved mean improvement 1.935793; the paired difference is effectively zero.
- Ungated memory achieved 1.903895 and was worse than model-only.
- The current multi-step acceptance gate failed because it did not demonstrate meaningful improvement over model-only or nonzero accepted memory use.

This does not prove goal-relative ridge will fail in control. It means there is no evidence yet that its prediction advantage produces better decisions.

### 3.4 Scope remains synthetic and finite-horizon

Targets measure six-step discounted return under exploratory continuation. They are not optimal long-horizon action values. The evaluation does not establish real-world transfer, autonomous representation discovery, or AGI.

## 4. Promotion gate for a future candidate-vs-production experiment

Keep the candidate frozen (feature map and ridge 0.1) unless a new model-development phase is explicitly opened. Before any promotion decision, run a separate, preregistered head-to-head experiment:

1. **Direct comparator:** evaluate goal-relative ridge against the actual selected local-kernel production estimator on identical training, calibration, validation, and untouched test partitions. Include the latent-quadratic ridge as a secondary reference only.
2. **Fair fitting:** same observations, target definition, training seed budget, action coverage, and tuning budget. Any hyperparameter selection must use training/selection partitions only.
3. **Uncertainty calibration:** calibrate on a dedicated disjoint partition; report empirical coverage, interval width/sharpness, calibration by action and state region, and unsupported-query rate. Do not reuse the previous 9.903 multiplier without evidence.
4. **Support and fallback:** candidate must expose local support/effective sample size and a defined abstention/fallback path. Out-of-distribution queries must not silently return overconfident point predictions.
5. **Prediction evaluation:** paired per-seed MAE/RMSE and seed-bootstrap intervals on untouched same-dynamics and predeclared stress conditions.
6. **Policy evaluation:** shadow first, then equal-budget paired candidate-vs-production policy evaluation on fresh seeds. Report accepted action changes, per-seed task outcomes, paired confidence intervals, and comparisons against model-only and random baselines.
7. **No test tuning:** freeze candidate, calibration, thresholds and promotion criteria before untouched policy evaluation.
8. **Operational checks:** compare runtime, memory footprint, model size, and persistence/restart behavior on the intended ordinary home-machine configuration.

Proposed minimum acceptance criteria:
- Candidate prediction error is lower than the selected local-kernel production estimator on untouched same-dynamics seeds, with both paired MAE and RMSE 95% upper bounds below zero.
- Calibration coverage is within a predeclared tolerance of its target (90% target; suggested acceptable empirical range 87–93%) without pathological interval width or a very high abstention rate.
- Candidate has a reliable support/fallback mechanism and no material degradation on either predeclared transfer stress condition.
- In the untouched paired policy test, candidate-driven decisions improve the task metric over the current production policy; lower 95% confidence bound for paired improvement must exceed a predeclared practically meaningful margin (proposed +0.01 in the current normalized goal-improvement metric). A prediction-only win is insufficient.
- No material runtime, memory, or restart regression.

These are proposed D-stage criteria for approval before the next experiment, not results already achieved.

## 5. Final review disposition

| Review dimension | Result |
|---|---|
| Replicated prediction gain vs latent-quadratic ridge | PASS |
| Corrected alternate-observation goal reference | PASS |
| Direct comparison vs selected local-kernel production estimator | NOT TESTED |
| Candidate uncertainty calibration | NOT IMPLEMENTED / NOT TESTED |
| Candidate support and safe fallback | NOT IMPLEMENTED / NOT TESTED |
| Candidate-vs-production policy evaluation | NOT TESTED |
| Operational cost comparison | NOT TESTED |
| Production estimator promotion | **NOT APPROVED** |

**Disposition: CONDITIONAL — retain goal-relative ridge as a frozen research candidate; keep local-kernel production estimator and model-only fallback unchanged.**

Recommended next increment: **Sprint 1.1.5-E — Goal-relative vs Production Estimator Head-to-Head**, beginning with a preregistered direct comparison and candidate uncertainty/support design. Do not integrate the candidate into action selection until those gates are passed.

No merge or production promotion is authorized by this review.
