# CLM v0.1.2 — Frozen Validation Protocol

**Status:** Frozen protocol; implementation and execution not yet authorised.  
**Branch:** `brain-os-core-learning-model-v0-1`  
**Mathematical review:** [CLM v0.1.2 Mathematical Review](CLM-MATHEMATICAL-REVIEW-V0.1.2.md)  
**Baseline:** v0.1 and v0.1.1 remain unchanged.  
**Scope:** Compare conditional forward selection and elastic-net sparse readout in the existing synthetic world. No integration or production promotion.

## 1. Questions

The experiment tests whether either revised selector can:
1. preserve predictive transfer to unseen state/action combinations;
2. reduce selected representation size relative to v0.1.1;
3. avoid nonlinear feature selection in a no-interaction world;
4. produce numerically stable, reproducible fits under correlated candidates;
5. maintain exact SQLite restart prediction and continued learning;
6. remain inexpensive on a standard CPU.

A positive result supports only compact predictive feature selection inside the supplied 64-feature grammar.

## 2. Frozen candidates

All methods receive the same observable inputs and same 64-feature candidate grammar.

- **Baseline L:** fixed linear model using the 11 base features.
- **Baseline V11:** frozen CLM v0.1.1 selector and implementation, without modification.
- **Candidate A:** conditional forward selection using the Schur-complement gain and explicit complexity objective from the mathematical review.
- **Candidate B:** elastic-net sparse readout using the objective and deterministic solver from the mathematical review.
- **Random-feature control:** same number of nonlinear features as the candidate model, selected deterministically from the eligible nonlinear dictionary, with coefficients fitted on training plus calibration.
- **Shuffled-outcome control:** train using a deterministic permutation of training outcomes while preserving input/action rows; no calibration or held-out outcome may be shuffled into training.
- **Action-blind control:** fit without action channels or sensor-action/action-pair features.

No method may receive latent factors, mixing matrices, hidden coefficients or environment labels.

## 3. Data partitions and seeds

Use disjoint seed ranges and independent deterministic random streams.

| Partition | Seeds | Purpose |
|---|---|---|
| Development | 2001–2010 | Debugging and solver verification only; never reported as confirmatory evidence |
| Calibration | 2101–2120 | Select one global configuration for A and one for B using calibration outcomes only |
| Confirmatory interaction | 3001–3020 | One frozen evaluation of predictive accuracy, complexity and stability |
| Confirmatory null world | 4001–4020 | False nonlinear selection and null-world degradation |

Each seed uses independent streams for training, calibration blocks and confirmatory held-out evaluation. All streams within a seed share the same hidden sensor mapping for the ordinary transfer test. The null-world seeds use a separately generated mapping and zero interaction coefficient.

No confirmatory seed may be used for development, model selection or threshold adjustment.

### Per-seed interaction-world data

- 700 isolated/no-op warm-up rows.
- 40 joint-action discovery rows.
- Five independent calibration blocks of 60 rows each (300 total).
- 500 confirmatory held-out joint-action rows.

Training rows are the 740 warm-up/discovery observations. Calibration blocks are used only for configuration selection and the one-standard-error rule. The final model is refitted on training plus all 300 calibration rows after the selector configuration is frozen. The 500 held-out rows are scored once and never fed back.

### Per-seed null-world data

- 700 isolated/no-op warm-up rows.
- 40 joint-action discovery rows.
- Five independent calibration blocks of 60 rows.
- 300 held-out joint-action rows.

The interaction coefficient is exactly zero. Use null calibration only to apply the already frozen selector configuration; do not retune on null held-out results.

## 4. Calibration procedure and freeze point

### Global configuration selection

Use only the calibration seed range 2101–2120. For A, evaluate the frozen complexity grid:

\[
\kappa\in\{0.25,0.5,1,2,4,8\}.
\]

For B, evaluate the frozen mixing grid:

\[
\rho\in\{0.25,0.5,0.75,1.0\},
\]

and a deterministic logarithmic \(\alpha\) grid generated from each training partition's \(\alpha_{\max}\), with 20 values spanning \(10^{-3}\alpha_{\max}\) through \(\alpha_{\max}\). The generation rule, scaling and solver tolerance must be implemented and unit-tested before calibration begins.

Aggregate calibration errors by seed and block. Choose one global configuration per candidate using mean calibration MAE and the one-standard-error parsimony rule. Complexity is the primary tie-breaker; deterministic grid order is the final tie-breaker.

After selecting configurations, record their exact values, code commit, solver settings and feature-count semantics in a freeze record. Only then may the confirmatory benchmark run.

If the calibration process cannot produce finite, reproducible fits, stop and fix correctness on development data; do not inspect confirmatory outcomes.

## 5. Pre-registered acceptance gates

All gates apply to the confirmatory interaction seeds unless stated otherwise.

### Predictive transfer
- Candidate A and/or B must improve mean held-out MAE over linear baseline by at least 20%.
- Paired 95% confidence interval for absolute MAE improvement must have lower bound above zero.
- Candidate must beat the random-feature and shuffled-outcome controls by paired 95% confidence intervals whose lower bounds are above zero.
- Report comparison against frozen v0.1.1; do not require a revised candidate to beat v0.1.1 if it achieves materially smaller representation with comparable accuracy.

### Compactness
- Median total selected feature count, including the 11 base terms, must be at most 12.
- No run may exceed 16 active features.
- Report every seed's feature count and active feature identities.
- At least one revised candidate must pass the predictive and compactness gates together to be considered a successful v0.1.2 result.

### Stability
- Report feature selection frequencies and mean pairwise Jaccard similarity across calibration blocks/resamples.
- Report prediction variation across resamples.
- Do not impose a semantic-stability claim. If features substitute while predictions remain stable, classify the representation as non-identifiable.
- Report family-level counts and selection rates (sensor-pair, sensor-action, action-pair).

### Null-world behaviour
- No more than 1 of 20 null confirmatory seeds may select any nonlinear feature.
- Report exact binomial/Wilson 95% interval; do not claim that 0/20 proves a population false-selection probability below 5%.
- Paired 95% confidence-interval upper bound for null-world MAE degradation versus linear must be no greater than 5%.

### Numerical correctness
- All coefficients, predictions, objective values and gains must be finite.
- No silent solver fallback or swallowed numerical failure.
- Report convergence failures, condition diagnostics and rejected near-zero-energy features.
- Correctness fixtures in the mathematical review must pass before any confirmatory run.

### Persistence and resources
- SQLite restart must restore predictions exactly within the existing documented floating-point tolerance and permit another update.
- Report CPU user/system time, elapsed time, heap delta, SQLite file bytes, model parameter count and solver iterations.
- Report runtime versions and measurement method.
- No raw observation rows retained in the learner's persisted model state.

## 6. Statistical reporting

- Report per-seed values, means, standard deviations and 95% confidence intervals.
- Use paired seed-level differences for model comparisons.
- Report absolute MAE differences as well as relative improvements.
- State the confidence-interval method; use the same method for all paired comparisons.
- Report calibration performance separately from confirmatory performance.
- Report prequential error separately from final frozen held-out error.
- Do not hide failed seeds, solver failures or resource outliers.
- Do not pool development/calibration results into confirmatory estimates.

## 7. Implementation and execution sequence

1. Preserve v0.1/v0.1.1 source, protocols, results and artifacts unchanged.
2. Implement A and B only on the isolated CLM branch after separate user authorisation.
3. Add unit tests for conditional gain, collinearity, elastic-net reference agreement, scaling, data boundaries, persistence and numerical failure handling.
4. Run all existing world-model and shared-core regression tests.
5. Run development seeds 2001–2010; fix defects without touching calibration/confirmatory partitions.
6. Run calibration seeds 2101–2120 once correctness is established.
7. Freeze global configurations and write a machine-readable freeze record.
8. Run confirmatory interaction seeds 3001–3020 and null seeds 4001–4020 once.
9. Publish full per-seed results and artifacts; document every gate as pass, fail or unscored.
10. Make no post-hoc changes. Any changed selector, threshold, feature grammar or protocol requires v0.1.3 and fresh confirmatory seeds.

## 8. Stop conditions

Stop before confirmatory evaluation if:
- conditional-gain reference tests fail;
- elastic-net solver does not match the reference fixtures;
- data partition boundaries cannot be demonstrated;
- solver outputs are non-finite or non-deterministic;
- calibration configuration cannot be frozen reproducibly.

If both revised candidates fail compactness or predictive gates, do not add more features or increase the cap. Revisit the representation hypothesis and candidate grammar in a new mathematical review.

## 9. Governance and interpretation

This protocol does not authorise code changes, benchmark execution, held-out evaluation, merge, PR promotion or integration. Each requires explicit approval.

Even a full pass establishes only compact predictive feature selection in the tested synthetic environment. It does not establish autonomous concept invention, semantic understanding, open-world causal discovery, robust continual learning or AGI.
