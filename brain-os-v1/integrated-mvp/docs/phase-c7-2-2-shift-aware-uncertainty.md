# C.7.2.2 — Shift-aware uncertainty and multi-horizon robustness

**Status:** Implemented as an isolated experiment; exact-head CI and final evidence pending. No merge.
**Parent:** C.7.2.1 temporal/piecewise candidates and seed-protocol hardening.
**Branch:** `agi/c7-2-2-shift-aware-uncertainty`

## Failure diagnosis carried forward

C.7.2.1 showed strong in-domain fit but severe shifted-coverage collapse. The C.7.2.2 experiment separates three possible responses:
1. **Adaptive uncertainty:** calibrate residuals after normalising by an observable proxy (ensemble disagreement plus feature-range novelty).
2. **Residual-based calibration:** horizon-specific empirical residual quantiles from an independent calibration partition.
3. **Conservative fallback:** use the residual quantile in-range and a deliberately wider maximum-calibration-residual fallback when feature novelty exceeds the calibration threshold.

None is assumed to provide distribution-free coverage under arbitrary shift. Coverage, interval width and prediction RMSE are reported together so that trivially huge intervals cannot be presented as a free win.

## Mixed-dynamics horizon-8 diagnosis

The benchmark reports ensemble, best-current and best-temporal rollout RMSE at horizons 1, 2, 4 and 8, both in-domain and shifted. It retains fold/seed-level evidence so horizon-8 degradation can be compared with horizon-1 error growth and with the other model families. This is diagnostic evidence, not causal proof.

## Data protocol

- 24 independently fitted folds per mechanism family.
- Per fold: 4 training seeds, 2 validation seeds, 2 calibration seeds and 4 final untouched test seeds.
- Three synthetic families: delayed-memory, threshold-switch and mixed-dynamics.
- 96 final test seeds per family; the same final seeds are evaluated in-domain and shifted.
- New seed namespace begins at 3,000,000 and is disjoint from the C.7.2.1 seed namespace.
- Strategy parameters are fitted only on calibration data. Final test outcomes are not used for model or strategy selection.

## Acceptance gates

Do not advance to C.7.3 unless all conditions are met:
- Exact-head tests, benchmark and independent protocol audit pass.
- Final untouched-seed shifted coverage is reported at every horizon for every strategy and family.
- Coverage is judged alongside interval width; target nominal coverage is 90%, with a preregistered acceptable empirical range of 85–95% on shifted final tests.
- No family/horizon may silently collapse below 80% coverage; any miss blocks advancement and requires a separately preregistered follow-up.
- Multi-step RMSE must be competitive: the chosen model may not be more than 5% worse than the best of ensemble/current/temporal at any family/horizon without an explicit, measured trade-off.
- Mixed-dynamics horizon-8 shifted RMSE and error-growth ratio are inspected explicitly.
- Results and limitations are retained as machine-readable artifacts. Integrity passing is not a performance pass.

## Limitations

Synthetic scalar systems are not real-world perception. The finite candidate family and synthetic shifts do not establish general OOD detection. The conservative fallback is a heuristic based on calibration residuals, not a formal safety guarantee. Sequential rollout errors are dependent; empirical coverage is descriptive.
