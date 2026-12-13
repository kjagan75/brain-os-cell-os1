# Sprint 1.1.5-E1.2.1 — Conditional calibration refinement

Status: **diagnostic completed; conditional-calibration gate failed; no promotion**  
Date: 13 December 2026  
Parent: PR #135, `sprint-1/integrated-learning-loop`

## Why this increment exists

E1.2 passed aggregate coverage and interval-width checks, but did not close conditional calibration:

- Candidate middle-region coverage was 95.89% for action 0 (n=146) and 96.35% for action +1 (n=137).
- Production also showed middle-region over-coverage in two cells.
- All five far cells used pooled fallback because calibration support was only 13–32 samples; test counts were 8–19.
- E1.2 judged cells using empirical point coverage alone. E1.2.1 adds 95% Wilson intervals so sampling uncertainty is visible and a point estimate alone cannot decide a subgroup gate.

The E1.2 untouched seeds remain closed. They must not be used to tune or select E1.2.1 calibration.

## Frozen components

- Reconstruct the same production local-kernel estimator and 10-feature goal-relative ridge candidate from E1.1 training seeds 19500–19531.
- Reconstruct the paired affine alternate-to-base sensor map from E1.1 alignment seeds 19600–19615.
- Keep candidate ridge 0.1, feature map, production kernel settings, support thresholds, and all model coefficients unchanged.
- No planner, memory gate, policy, or action-selection changes.
- The experiment harness may condition environment initial states on encoded latent region to obtain enough conditional samples. The learner receives only encoded observations and never receives hidden simulator state.

## E1.2.1 sampling design

For each of the 15 action × region cells:

- Collect 800 supported calibration targets, 200 validation targets, and 800 untouched test targets as requested sample counts.
- Build independent state pools from seeded exploratory trajectories under the original bounded initial-state distribution, retaining states by encoded base-latent region (near <0.5, middle 0.5–<1.0, far >=1.0). The harness conditions which recorded state enters a rollout; the learner receives only encoded observations.
- Fix the first action to the cell's action; use seeded exploratory continuation for the remaining five steps.
- Generate independent calibration, validation and untouched state pools from seed bases 21000, 31000 and 41000.
- Report requested and supported samples, per-cell support rate, calibration source, multiplier, coverage, Wilson interval, interval width and pooled-only counterfactual.
- Require at least 700 supported calibration and test samples per cell, plus at least 95% support within every cell. Cells that miss these thresholds are underpowered/fail support; they cannot be silently passed using pooled estimates.

This is a conditional, region-stratified diagnostic. Its aggregate coverage is not intended to represent the natural frequency of states; E1.2 remains the natural-frequency reference.

## Statistical decision rules

- Target coverage remains 90%; nominal acceptable band remains 87–93%.
- Report 95% Wilson intervals for aggregate and all 15 held-out cells.
- A cell passes only when its entire Wilson interval lies inside 87–93%.
- Label intervals wholly above 93% as confirmed over-coverage and wholly below 87% as confirmed under-coverage.
- If the interval overlaps a boundary, label it possible over/under-coverage or inconclusive; do not call it a pass.
- Require aggregate Wilson interval within target, adequate per-cell calibration/test support, at least 95% per-cell support, and no more than 5% aggregate interval widening versus pooled-only calibration.
- Calibrate production and candidate independently. Unsupported estimates remain unsupported and are excluded from coverage denominators but counted in support rates.
- No test result may alter the frozen calibration multipliers.

## Implementation

- `src/conditional-uncertainty-calibration-refinement.mjs`: region-stratified paired rollout collection, independent per-cell calibration, Wilson intervals and explicit three-state subgroup decisions.
- `src/run-conditional-uncertainty-calibration-refinement.mjs`: reproducible runner and machine-readable JSON.
- `test/conditional-uncertainty-calibration-refinement.test.mjs`: frozen-model, hidden-state isolation, 15-cell reporting and underpowered-gate tests.
- `.github/workflows/test.yml`: exact-PR-head E1.2.1 evidence job retaining `brain-os-sprint1-e1-2-1-evidence`.

## Decision after evidence

E2 shadow evaluation and E3 equal-budget policy evaluation remain blocked until the E1 prediction and conditional-calibration gates pass. Even a passing E1.2.1 result does not itself demonstrate improved decisions or AGI; it only validates uncertainty estimates under this controlled synthetic paired affine sensor condition.

No production change or merge is implied.
