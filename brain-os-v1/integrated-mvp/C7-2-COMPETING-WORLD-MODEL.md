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

## Initial held-out results (24 seeds per family)

Exact C.7.2 workflow run [#49227574099](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49227574099) passed the tests, benchmark and 5/5 integrity checks. Its evidence artifact contains per-seed outcomes. The benchmark now compares the ensemble with the validation-selected single candidate and persistence.

| Family | Ensemble 1-step RMSE | Best single RMSE | Persistence RMSE | 90% interval empirical coverage |
|---|---:|---:|---:|---:|
| Nonlinear feedback | 0.01114 | 0.01099 | 0.15189 | 96.4% |
| Threshold dynamics | 0.01062 | 0.01061 | 0.13776 | 89.0% |
| Delayed memory (partially observed) | 0.04348 | 0.04347 | 0.15911 | 88.8% |

| Family | Ensemble horizon 1 | Horizon 2 | Horizon 4 | Horizon 8 |
|---|---:|---:|---:|---:|
| Nonlinear feedback | 0.01114 | 0.01388 | 0.01555 | 0.01618 |
| Threshold dynamics | 0.01062 | 0.01334 | 0.01508 | 0.01575 |
| Delayed memory | 0.04348 | 0.05201 | 0.06672 | 0.07763 |

### Interpretation
- The ensemble is essentially tied with, but does **not** beat, the best validation-selected single candidate in these tests. Retaining alternatives is useful for uncertainty and model comparison, but ensembling has not yet demonstrated a predictive accuracy advantage.
- Persistence is substantially weaker in these generated settings, but this is not a universal baseline result.
- Error grows with rollout horizon. The delayed-memory family is materially harder because the learner receives only the current scalar state while the generator also depends on the previous state. This is a partial-observability failure signal, not something to hide with a larger polynomial.
- Interval coverage is near the nominal 90% target for threshold and delayed-memory cases, and conservative on nonlinear feedback. Coverage is averaged across correlated sequential samples; it is descriptive, not an independent-sample confidence guarantee.
- The integrity audit's 5/5 pass means the benchmark was structured and reported correctly; it does not mean the learner passed a performance or calibration threshold.

**C.7.2 status:** prototype and dedicated validation pass; performance findings are mixed and expose next research requirements. Do not advance to C.7.3 until model diversity is made meaningful (e.g. temporal/state-augmented and piecewise candidates), uncertainty is stratified by horizon and distribution shift, and paired held-out comparisons are preregistered.
