# Sprint 1.1.5-E1.2.2 — Continuous uncertainty and support diagnostic

**Status:** planned diagnostic; no estimator or policy promotion  
**Parent:** PR #135, Sprint 1 integrated learning loop  
**Branch:** `sprint-1/e1-2-2-continuous-support-diagnostic`  
**Frozen source baseline:** `897f3806f5fb030c33bb37c98c0296a73999b9ee`

## 1. Why this increment exists

The latest exact-head E1.2.1 artifact has now been downloaded and inspected. It is generated from the current PR #135 head `897f3806f5fb030c33bb37c98c0296a73999b9ee` (artifact ID `16682166006`, SHA-256 `0b54aee027b4df16c5c5abdc1f230f625494c58ab8e94394d7ae0cdbcb97ed20`). Exact-head BRAIN-OS CI run `49127696408` and E2E run `49127696395` both completed successfully.

The artifact reproduces the documented E1.2.1 findings:
- Both estimators support 11,020 / 12,000 requested queries (91.83%); the far-region cells have only 70.5–78.9% support.
- Candidate aggregate coverage is 89.17% (95% Wilson CI 88.57–89.73%); production is 92.69% (92.18–93.16%). Production's strict aggregate interval-containment gate is inconclusive.
- Candidate interval width is 0.48920 vs 0.48571 pooled-only (ratio 1.0072); production is 0.63316 vs 0.60384 (ratio 1.0486).
- Both estimators show serious within-cell variation: candidate action 0 / middle coverage is 70.37% (CI 67.12–73.44%), while action -1 / near is 99.12% (98.20–99.58%). Production has the same action 0 / middle under-coverage at 77.62% (74.61–80.38%) and confirmed over-coverage in action -1 / near.
- Far cells are underpowered because many queries are outside the frozen estimators' support envelope. Calibration cannot repair unsupported estimates.

The important diagnosis is not simply “use more calibration samples.” The broad action × near/middle/far cells combine heterogeneous states, and supported-query calibration is confounded with support-envelope failure unless these are measured separately.

## 2. Objective

With both estimators, features, coefficients, support thresholds, sensor alignment, planner, memory gate and action policy frozen, determine how predictive residuals and calibration quality vary continuously with:
- goal-relative radius;
- nearest normalized training-state distance;
- effective local support;
- first action;
- predicted standard error / interval width.

Also measure unsupported-query rates separately under (a) natural state-frequency sampling and (b) region-stratified diagnostic sampling.

This is an explanatory diagnostic only. It must not tune, promote or replace either estimator.

## 3. Frozen components and safeguards

- Reconstruct the same production local-kernel estimator and frozen 10-feature goal-relative ridge candidate from E1.1 training seeds 19500–19531.
- Reconstruct the same paired affine alternate-to-base sensor alignment from seeds 19600–19615.
- Keep the candidate feature map, ridge coefficient 0.1, production kernel settings, support thresholds and all fitted model parameters fixed.
- Keep planner, memory gate, policy and action selection unchanged.
- The learner receives encoded observations only; hidden simulator state may be used by the experiment harness solely to generate/label environment outcomes, never as model input.
- Do not use any E1.2.1 calibration, validation or untouched test samples for fitting or selection.
- Do not widen intervals globally, alter support thresholds or select a better estimator from this diagnostic.

## 4. Data partitions and sampling

Use fresh independent seed bases, asserted disjoint from all earlier E1/E1.1/E1.2/E1.2.1 partitions:
- calibration: 51000 onward;
- validation: 61000 onward;
- untouched test: 71000 onward.

Use the same finite-horizon target definition as E1.2.1 (six-step discounted cumulative goal-distance reduction, gamma 0.85, fixed first action and seeded exploratory continuation).

Collect two evaluation populations per partition:
1. **Natural distribution:** ordinary seeded exploratory trajectories under the original bounded initial-state distribution. Preserve natural state frequencies.
2. **Region-stratified diagnostic:** enough reachable near/middle/far states to inspect the previously underpowered far support envelope. Label the population as stratified; never mix its aggregate coverage with natural-frequency coverage.

Use calibration data only to define continuous-distance quantile cut points. Freeze those cut points before validation and untouched evaluation. Report raw continuous scatter/summary statistics as well as quantile groups; quantile groups are diagnostic summaries, not new calibration cells.

## 5. Required per-query measurements

For every requested query and each frozen estimator, retain:
- action and population type;
- goal-relative radius;
- nearest normalized training-state distance;
- effective local support (or the estimator's exact available support statistic);
- supported / unsupported decision and reason;
- predicted mean and standard error;
- absolute and signed residual, squared residual and standardized absolute residual when supported;
- nominal interval coverage indicator and interval width.

For unsupported queries, retain them in support-rate denominators and report their distance/support distribution. Do not silently drop them or assign a fabricated residual.

## 6. Required analysis

Report separately by estimator, action and population:
- total requested, supported and unsupported counts and rates;
- coverage with 95% Wilson intervals on supported queries only;
- MAE, RMSE, mean absolute standardized residual and 90th/95th percentile standardized residual;
- interval width and calibration multiplier;
- metrics across frozen calibration-derived quantile bands of radius, nearest-neighbour distance and effective support;
- support rate across the same bands;
- continuous rank association between each diagnostic variable and absolute/squared/standardized residual (with method and sample count);
- calibration-vs-validation-vs-untouched stability;
- candidate-vs-production paired differences on the same supported queries and separate support disagreements.

Avoid causal language: association between distance/support and residual is diagnostic, not proof that either causes the error.

## 7. Decision rules

E1.2.2 has no estimator-promotion gate. Its completion gate is:
- frozen-model and seed-isolation assertions pass;
- natural and stratified populations are reported separately;
- supported calibration and unsupported support-envelope outcomes are both accounted for;
- every required continuous diagnostic is present for both estimators;
- validation and untouched summaries are generated without tuning on them;
- exact-head CI/E2E pass and the full JSON evidence artifact is retained.

After E1.2.2, write a separate decision note choosing one of:
1. retain both models and refine support representation;
2. design a continuous calibration-scale model for a separately preregistered experiment;
3. improve training coverage/data acquisition;
4. stop this estimator line if the diagnostic does not identify a tractable, reproducible cause.

Any subsequent calibration model must be fitted on new training/calibration data and tested on new untouched seeds. E2 shadow evaluation and E3 equal-budget policy evaluation remain blocked until uncertainty and support behavior are understood and the user-approved gate is satisfied.

## 8. Implementation deliverables

- A dedicated E1.2.2 diagnostic module and reproducible runner.
- Unit tests for frozen parameters, hidden-state isolation, seed disjointness, population separation, support accounting, quantile-cutpoint isolation and deterministic output.
- Dedicated BRAIN-OS CI job and retained machine-readable artifact.
- This plan plus a results/decision note linked from the Sprint 1 implementation plan and PR #135.
- No production estimator, planner, memory or action-selection behavior changes.

## 9. Next action

Implement the diagnostic as an isolated research module on this branch. First verify the runner against small test sample sizes, then run the preregistered full partitions, inspect the artifact, and decide the next experiment from the evidence.