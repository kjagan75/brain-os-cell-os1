# Sprint 1.1.4 — Action-value model diagnosis and comparison

Status: implementation and exact-head validation complete; planning acceptance gate failed. PR #135 remains draft/open/unmerged.

## Objective

Investigate why the Sprint 1.1.3 multi-step utility gate abstained on almost every memory proposal. Separate state/action coverage from estimated utility advantage, compare a regularised action-conditioned value model with the local-neighbour baseline, calibrate uncertainty on fresh seeds, freeze the selected model, and evaluate on untouched paired episodes.

## Implementation

- Preserved the Sprint 1.1.3 local-kernel multi-step value estimator as a baseline.
- Corrected sample metadata retention: every training row preserves its seed, step and horizon. Per-action unique-seed diagnostics now measure actual seed diversity.
- Added per-action latent-state bounds and nearest-neighbour distance summaries.
- Added a quadratic ridge regression model fitted independently for each discrete action. Its features are [1, z1, z2, z1², z2², z1·z2]; regularisation is applied to non-intercept coefficients. Prediction uncertainty uses residual variance and ridge leverage.
- Model selection uses held-out action-value MAE on its own seed partition. Uncertainty calibration uses a second, separate seed partition. Validation is reported but does not search confidence thresholds. The selected model and calibrated multiplier are frozen before untouched paired tests.
- Corrected calibration to use the same standard-error scale as the planner gate.
- Corrected ungated-policy instrumentation so it records the number of memory action changes actually applied.
- The model predicts a discounted six-step return (gamma 0.85) under exploratory continuation, conditioned on the first action. This is not an optimal long-horizon value function.

## Exact-head validation

Implementation head: `8b6779adb00c1764b3c983623c78f6b4afdabb5e`.

- BRAIN-OS CI run #49100326381: success. Sprint 1 integration tests, full runner and evidence artifact passed.
- E2E Research Validation run #49100326375: success. All existing E2E regression suites and benchmark evidence passed.
- Machine-readable artifact: `brain-os-sprint1-evidence`, artifact ID `16670054543`.
- Seed partitions are disjoint; model is frozen before untouched testing; policy action budgets are equal.

## State/action coverage diagnosis

Training used 1,920 multi-step returns from 24 independent seeds. Every discrete action was represented across all 24 seeds:

| Action | Training samples | Unique seeds |
|---:|---:|---:|
| -1.0 | 385 | 24 |
| -0.5 | 342 | 24 |
| 0.0 | 400 | 24 |
| +0.5 | 386 | 24 |
| +1.0 | 407 | 24 |

For the local-kernel estimator, per-action nearest-neighbour distances in latent units had p50 values approximately 0.030–0.036 and p90 values approximately 0.074–0.081. The separate model-selection split supported 932/960 kernel estimates (97.08%) and 934/960 ridge estimates (97.29%). The uncertainty calibration split supported all 960/960 estimates.

Conclusion: the broad action sample counts and calibration-query support are adequate on this synthetic same-distribution experiment. Sparse global action coverage is not the main reason for abstention. This does not rule out local coverage gaps under distribution shift.

## Model comparison and uncertainty calibration

Model-selection split: 12 independent seeds, 960 multi-step action returns.

| Estimator | Held-out MAE | Supported / 960 | Support rate |
|---|---:|---:|---:|
| Local kernel | **0.128854** | 932 | 97.08% |
| Quadratic ridge | 0.130778 | 934 | 97.29% |

The local kernel was selected by lower held-out MAE. Its advantage over ridge was small: 0.001924 absolute MAE. The ridge model did not improve prediction on this selection split.

Independent uncertainty calibration split: 12 seeds, 960 supported outcomes.
- Target empirical coverage: 90%.
- Observed coverage: 89.8958%.
- Required uncertainty multiplier: 9.9031.

Interpretation: the calibration procedure reaches approximately its target coverage, but only after multiplying nominal standard errors by about 9.9. The underlying uncertainty estimates are therefore substantially under-scaled relative to held-out multi-step return errors. The model's prediction error remains nontrivial, even though state/action support is broad.

## Untouched paired policy results

Same dynamics: 30 paired episodes × 35 actions per policy.

| Policy | Mean goal-distance improvement | Memory proposals | Memory actions applied |
|---|---:|---:|---:|
| Gated memory | 1.935793 | 144 | **0** |
| Model-only | 1.935793 | 0 | 0 |
| Ungated memory | 1.903895 | 214 | 214 |
| Random | 1.491631 | 0 | 0 |

- Gated memory vs model-only paired difference: 0.000000; 95% interval [0, 0].
- Gated memory vs random: +0.444162; 95% interval [+0.355063, +0.533261].
- Ungated memory vs model-only: -0.031898; 95% interval [-0.036274, -0.027521]. Ungated memory lost on all 30 paired episodes.
- Gate rejected all 144 proposed changes for estimated utility advantage, not for lack of support.

Changed dynamics: 16 paired episodes.
- Gated memory/model-only: 1.249751; random: 1.181634; proposals 33, accepted 0.
- Ungated memory: 1.162635; 172 memory action changes applied.
- Gated policy has no regression because it exactly falls back to model-only. Ungated memory is worse descriptively; its paired interval versus model-only includes zero.

Alternate sensor mapping: 16 paired episodes.
- Gated memory/model-only: 1.318572; random: 0.728344; proposals 66, accepted 0.
- Ungated memory: 1.229333; 294 memory action changes applied.
- Ungated memory vs model-only paired difference: -0.089238; 95% interval [-0.129076, -0.049400].

## Acceptance decision

`gatePass: false`.

- Meaningful same-dynamics improvement over model-only: failed.
- Improvement over random: passed, but model-only also beats random.
- Nonzero accepted memory actions: failed (zero accepted).
- Changed-dynamics and alternate-sensor non-regression: passed only because the gate always falls back to model-only.
- No evidence that memory-driven planning has improved.

The utility estimator has not earned authority to influence planning. Keep model-only planning authoritative; run the gate in shadow/evaluation mode. Do not loosen the uncertainty multiplier or tune on final test seeds to force action acceptance.

## What Sprint 1.1.4 establishes

1. Corrected seed diagnostics show 24 independent training seeds contribute to every discrete action.
2. Broad action/state coverage alone does not solve the utility problem.
3. Quadratic ridge did not outperform the local kernel on held-out action-value MAE.
4. The calibrated uncertainty scale remains about 9.9 times the nominal estimate, so the gate rejects all proposals.
5. Ungated memory actions degrade same-dynamics performance and alternate-sensor performance.
6. Safe fallback is working, but useful memory-driven planning is still unproven.

## Next research direction

Do not repeat a confidence-threshold search. The next increment should diagnose target/predictor mismatch: inspect multi-step return variance by state region, whether exploratory continuation makes first-action values too noisy, whether the latent goal-distance reward is an adequate planning objective, and whether a cross-fitted/bootstrapped value ensemble can estimate epistemic versus irreducible uncertainty separately. Any revised estimator must be selected and calibrated on fresh seeds, frozen, then tested on a new untouched paired split. Keep model-only as the control and authority until a real positive paired improvement is demonstrated.

All results are from a bounded synthetic environment. They do not establish real-world transfer, general intelligence or AGI.
