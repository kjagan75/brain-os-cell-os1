# C.7.2.5 — Robust selection and risk-stratified calibration

**Status:** implementation and fresh development CI pending. No freeze, confirmation run, or merge.
**Parent:** C.7.2.4 / PR #158.
**Branch:** `agi/c7-2-5-robust-selection-calibration`

## Evidence motivating the increment

C.7.2.4's 13,000,000+ development artifact showed:
- Threshold-switch selected current-polynomial models had shifted evaluation instability of 1/96 rollouts at h4 and 5/96 at h8; the ensemble baseline had zero unstable rollouts at both horizons.
- Current-polynomial candidates were selected in 23 of 24 folds. The benchmark did not retain failure reasons or rollout margin, so it could not distinguish abrupt envelope crossing from gradual loss of stability margin.
- Mixed-dynamics h1 was near its best baseline, but h8 RMSE was 0.169696 versus 0.161439 for the current baseline (5.11% regret).
- Shifted coverage was within the 85–95% target, but intervals remained broad in some horizons.

These are observed benchmark outcomes, not yet a proven causal diagnosis.

## Changes under test

### 1. Threshold-switch stability
- Record rollout failure reason, minimum stability margin to the training-state envelope, and mean margin for each candidate and baseline.
- Include the ensemble in the actual selection pool, rather than only using it as a post-selection comparison.
- Penalise candidates that approach the rollout boundary even when they technically pass validation stability.
- Keep failed rollouts visible in the instability count and effective coverage; do not silently drop them.

### 2. Mixed-dynamics horizon-specific regret
- Calculate the best validation RMSE independently at h1, h2, h4 and h8 across eligible candidates and the ensemble.
- Record each candidate's regret at each horizon and its worst-horizon regret.
- Select a separate predictor for each forecast horizon from the audited current, temporal and ensemble baselines. This lets h1 retain its best short-horizon model while h8 uses the model validated for long rollouts.
- Prefer the ensemble for a horizon when its validation RMSE is within 5% of the best baseline and its stability margin is at least 0.03 higher.
- Select with a robust objective that combines the existing weighted RMSE, worst-horizon regret and stability-margin deficit:
  `robustScore = weightedRMSE × (1 + 0.25 × worstHorizonRegret + 0.15 × marginDeficit)`.
- The stability-margin target is 0.20 of the training-envelope limit. This is a selection heuristic to be tested, not a formal stability theorem.

### 3. Risk-stratified interval calibration
- Use four risk strata and a 92% finite-sample conformal target; C.7.2.5's first 95%/six-stratum run achieved coverage but widened intervals and over-covered some horizons.
- Use the finite-sample conformal rank `ceil((n+1) × coverage)` for global and per-stratum residual radii.
- Require at least 20 calibration residuals per stratum; sparse strata fall back to the global radius.
- Preserve nondecreasing radii with risk and the 3× global-radius cap.
- Report bin counts, radii, interval width, shifted coverage and effective coverage together.

### 4. Fresh evaluation and seed safety
- Final fresh development namespace: **15,000,000+** for training, validation, calibration and paired evaluation.
- Confirmation namespace: **11,000,000+** remains reserved and untouched.
- 24 folds per family, 96 paired evaluation seeds per family.
- No confirmation workflow is added or invoked by this increment.

## Review criteria

- Regression and focused tests pass.
- Audit validates source commit, seed separation, paired regimes, candidate parity, four calibration strata and finite stability diagnostics.
- Shifted coverage remains 85–95% at every family/horizon.
- Threshold-switch instability must be reported with failure reasons and stability margins; target is zero selected-model unstable rollouts.
- Mixed-dynamics h8 regret must be at most 5% against the best baseline without materially degrading h1.
- Interval-width reductions count only if shifted coverage remains within range and effective coverage is also reported.
- Every selected identity must map to an exact baseline identity; matching candidate parity must remain exact.

Passing development checks permits a separate freeze review only. It does not authorize confirmation or merging.

## Limitations

This remains a synthetic scalar benchmark with a finite, hand-specified model family. The rollout boundary is a heuristic. Risk-stratified empirical intervals are not distribution-free OOD guarantees. None of these results establishes general intelligence or real-world safety.
