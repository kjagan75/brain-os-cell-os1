# C.7.2.3 — Stability-constrained learning and multi-horizon selection

**Status:** isolated implementation; development CI/evidence pending. No merge.
**Parent:** C.7.2.2 shift-aware uncertainty (PR #156).
**Branch:** `agi/c7-2-3-stability-constrained-learning`

## Evidence motivating this increment

The retained C.7.2.2 artifact (source commit `400eefc3ac1dfd040b492576f3f688c4df3a17a1`) reports mixed-dynamics shifted horizon-8 RMSE:
- Ensemble: 0.20283
- Current-state: 0.18824
- Temporal: 4.618e21

The temporal model is therefore catastrophically unstable in this setting. The existing learner uses unscaled polynomial and interaction features, a fixed near-zero ridge term, normal-equation fitting, and chooses the best candidate primarily by one-step validation RMSE. The evidence is consistent with ill-conditioned polynomial extrapolation and recursive error amplification; C.7.2.3 explicitly measures conditioning and rollout stability rather than treating this diagnosis as proven.

## Changes

1. **Feature conditioning:** centre and scale non-intercept features, estimate the Gram-matrix condition number, and reject candidates above the configured condition threshold.
2. **Regularisation:** compare ridge strengths across current/temporal linear, polynomial and piecewise candidate families.
3. **Explicit rollout guard:** reject a candidate if a validation rollout is non-finite or exceeds a training-derived state envelope.
4. **Multi-horizon selection:** score every eligible candidate at horizons 1, 2, 4 and 8; use the worst of in-domain and known-shift validation RMSE at each horizon. Prefer the best current-state candidate when it is within 25% of the best single candidate on that worst-case validation score; this is a deliberate simplicity bias against temporal overfit. A stable three-candidate ensemble is also scored as a baseline.
5. **Risk-conditioned intervals:** calibrate horizon-specific residual quantiles across risk bands derived from action-range novelty; this prevents ordinary in-domain state growth from inflating every interval. A three-member validation-ranked ensemble is evaluated as a candidate and selected only when its stable multi-horizon validation score beats the best single candidate. Enforce monotone widening by risk and cap interval radii at three times the global calibration quantile.

## Seed protocol

Two disjoint modes are provided:
- **Development mode:** namespace starts at 8,000,000. Use only to diagnose and tune.
- **Confirmation mode:** namespace starts at 11,000,000. Do not run until model family, regularisation, stability thresholds and calibration method are frozen.

Each mode has 24 folds per family, 4 training seeds, 2 validation seeds, 2 calibration seeds and 4 paired evaluation seeds per fold (96 per family). Training, validation and calibration use full independent episodes (up to 240 transitions); validation and calibration include both in-domain and the explicitly defined synthetic shift variants for each development seed. Confirmation trajectories are never used to fit, calibrate or select. The three families remain delayed-memory, threshold-switch and mixed-dynamics. Confirmation seeds are never used for selection. The same confirmation seeds are evaluated in-domain and shifted.

## Confirmation acceptance gates

- Shifted coverage 85–95% at each horizon and for each family; no family/horizon below 80%.
- No unstable selected-model rollout on the confirmation set.
- Selected-model RMSE no more than 5% worse than the best finite ensemble/current/temporal baseline at every family/horizon.
- Report interval width beside coverage; the risk-band interval cap is enforced.
- Exact-head tests and protocol audit pass; all artifacts retained.
- Any failed gate blocks advancement to C.7.3.

## Limitations

This remains a synthetic scalar benchmark. Condition-number estimates and state-envelope guards are candidate-selection heuristics, not formal stability proofs. Risk-conditioned empirical intervals do not provide distribution-free OOD guarantees. Passing these tests would not establish real-world AGI or general-purpose world-model safety.
