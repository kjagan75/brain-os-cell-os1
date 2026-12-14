# C.7.2.1 — Temporal and mechanism diversity

**Status:** Implemented; exact-head CI and evidence pending. No merge.
**Parent:** C.7.2 competing hypotheses, uncertainty calibration and multi-step prediction.

## Hypotheses
- Current-state-only models fail when transition dynamics depend on unrepresented history.
- Temporal-state candidates should reduce held-out error when previous state/action carries predictive information.
- Piecewise hinge candidates should represent threshold changes that polynomial-only candidates may smooth over.
- Distribution shift should widen errors and reduce calibration coverage; the learner should detect degraded representation and request observations rather than overstate confidence.

## Implementation
Six competing candidate families: current-linear, current-polynomial, current-piecewise, temporal-linear, temporal-polynomial and temporal-piecewise. Temporal candidates receive the previous observed state and action. Piecewise candidates use hinge features at training-state quartiles. Candidate ranking uses validation data; horizon-specific absolute residual radii are estimated on a separate calibration partition.

The learner compares best temporal and best current-state validation RMSE. If temporal improves by at least the preregistered 15% threshold, it marks the current representation inadequate and requests two additional history observations. This is a prototype diagnostic, not yet a general active-sensing policy.

## Paired evaluation
24 fixed seeds per family; all model types receive identical train/validation/calibration/test episodes. Three synthetic families: delayed memory, threshold switch and mixed dynamics. Each seed has both in-domain and shifted test regimes. Report one-step and 1/2/4/8-step RMSE for ensemble, best current-state model and best temporal model, plus interval coverage separately at each horizon and representation-request rate.

## Interpretation limits
- Synthetic scalar dynamics do not establish perception or general intelligence.
- The model class is finite and manually specified; temporal history is supplied from recorded observations.
- A 15% validation improvement is a heuristic trigger and may be affected by noise or model-class misspecification.
- Shifted test regimes are synthetic parameter/action shifts, not arbitrary real-world distribution shift.
- Horizon-specific empirical coverage is descriptive; sequential errors are dependent.
- Integrity audit validates benchmark structure and reported metrics, not model superiority.

## Gate
Do not advance to C.7.3 until exact-head CI completes and paired results are inspected. Require explicit comparison of in-domain and shifted performance, horizon-wise coverage, temporal-vs-current improvements, and false-positive/false-negative rates for representation requests. Preserve C.7.1 and C.7.2 unchanged.
