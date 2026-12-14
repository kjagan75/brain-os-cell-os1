# C.7.2 — Competing hypotheses, calibrated uncertainty and multi-step prediction

**Status:** Implemented; awaiting exact-head CI and held-out evidence. No merge.
**Parent:** C.7.1 learner-side compositional hypothesis generator.

## Research questions
1. Does retaining structurally different candidate models improve robustness over committing to one selected grammar?
2. Do empirical residual intervals provide useful coverage on unseen observations?
3. How quickly does prediction error grow when the model recursively feeds predictions back into itself?
4. Does performance degrade on mechanisms outside the polynomial grammar?

## Implementation
- Five candidate configurations: linear, square-only, interaction-only, compositional and compact-compositional.
- Train/validation/calibration partitions are kept separate. Candidate ranking uses validation RMSE; calibration residuals are computed only after candidate selection.
- The retained portfolio predicts an ensemble mean and reports ensemble disagreement plus a held-out residual radius.
- Recursive rollout applies each action to the previous predicted state and reports horizon-wise state, interval and uncertainty.
- The benchmark uses 24 predeclared seeds for each of three synthetic families: nonlinear feedback, threshold dynamics and delayed-memory dynamics. The latter is intentionally only partially observable from the supplied one-dimensional state.

## Metrics
Report per-family and per-seed one-step RMSE, empirical interval coverage, and rollout RMSE at horizons 1, 2, 4 and 8. CI retains raw JSON and an integrity audit. The audit checks seed/family coverage and required metrics; it does not assert model superiority or calibration success.

## Important interpretation constraints
- Candidate models share a polynomial hypothesis grammar; model diversity is not unconstrained model invention.
- Empirical calibration on one calibration partition does not guarantee coverage under arbitrary distribution shift.
- Ensemble disagreement is a proxy for epistemic uncertainty, not a posterior distribution.
- Recursive multi-step uncertainty is approximate; errors and hidden-state ambiguity can accumulate.
- No causal claims follow from these observational synthetic transitions.
- The threshold and delayed-memory families are intended to expose model mismatch. A poor result is a useful failure, not a reason to tune on the held-out seeds.

## Gate
C.7.2 is not complete until exact-head CI, tests, benchmark and audit have completed. Review per-family results before advancing to C.7.3. Preserve C.7.1 and C.6 baselines unchanged.
