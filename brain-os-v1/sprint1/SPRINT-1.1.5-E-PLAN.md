# Sprint 1.1.5-E — Goal-relative vs Production Estimator Head-to-Head

Status: **STARTED — E1 evaluator and automated tests implemented; exact-head CI and full-seed evidence pending. No estimator promotion.**
Date: 2026-12-13
Parent: PR #135, `sprint-1/integrated-learning-loop`

## Objective

Determine whether the frozen 10-feature goal-relative per-action ridge candidate (ridge = 0.1) is genuinely better than the **selected local-kernel production estimator**, not merely the latent-quadratic ridge comparator. Evaluate predictive accuracy, uncertainty calibration, local support, abstention/fallback, and operational cost before considering any policy integration.

Production local-kernel estimator, planner, memory gate, and action selection remain unchanged throughout E1 and E2. Policy evaluation in E3 must use an isolated experimental/shadow path and fresh seeds; no live production switch.

## E-stage sequence

### E1 — Fair direct head-to-head and uncertainty/support diagnostics (first deliverable)

1. Reuse the frozen C.1 goal-relative feature map and ridge=0.1. Do not tune it on E1 evaluation data.
2. Fit the selected production local-kernel estimator and the frozen candidate on identical experience rows and identical multi-step return targets. Keep latent-quadratic ridge as a secondary reference only.
3. Use identical action coverage, data volume, training seeds, and observation streams. Feature standardisation is fitted on training rows only.
4. Model-selection/implementation choices, if any, are resolved on the selection partition only. Do not use calibration, validation, or untouched evaluation seeds to tune model parameters.
5. Give both estimators disjoint uncertainty-calibration data. Calibrate absolute standardized residuals to a 90% target. Report empirical coverage and interval width, including per-action and state-region breakdowns.
6. Expose candidate local support: action-specific sample count, effective local support, nearest normalized state distance, and an explicit unsupported result. Use the same support geometry/threshold family as the local-kernel baseline for a fair operational comparison.
7. Unsupported candidate queries must abstain and use the unchanged production estimator/model-only fallback; never silently return an unqualified point estimate.
8. Report per-seed paired MAE/RMSE, support rate, coverage, interval width, abstention/fallback rate, runtime, memory, and model size.

### E2 — Shadow decision evaluation

- Run both estimators in parallel on the same held-out observations without allowing candidate output to affect actions.
- Compare action-value ranking agreement, uncertainty quality, support disagreement, and candidate-vs-production action recommendations.
- Diagnose disagreement by action and state region. No threshold tuning on E3 test seeds.

### E3 — Equal-budget paired policy evaluation

- Only proceed if E1/E2 gates pass.
- Freeze model parameters, calibration multipliers, support thresholds, fallback behavior, and policy acceptance margin before opening fresh policy-test seeds.
- Compare production policy, candidate-assisted policy, model-only, and equal-budget random baseline on paired episode seeds.
- Report per-seed task outcomes, accepted action changes, unsupported/fallback counts, paired confidence intervals, and transfer stress tests.
- Candidate decisions must be evaluated in an isolated experimental policy; production remains unchanged.

## Preregistered seed partitions

Use fresh seed ranges disjoint from A, B, C, C.1, and prior Sprint 1.1.1–1.1.4 runs:

| Partition | Seeds | Purpose |
|---|---|---|
| Training | 18800–18831 | Fit both models on identical experience |
| Model selection | 18900–18915 | Resolve implementation choices only |
| Uncertainty calibration | 19000–19023 | Separate 90% uncertainty calibration |
| Validation | 19100–19115 | Validate frozen support/fallback and shadow diagnostics |
| Untouched same dynamics | 19200–19223 | Primary paired predictive evaluation |
| Changed dynamics | 19300–19323 | Predeclared transfer stress |
| Alternate observations | 19400–19423 | Predeclared sensor stress |

Default data-generation settings: 80 transitions per seed, six-step discounted return, gamma 0.85, same first-action conditioning and exploratory continuation as Sprint 1.1.5-C. Seed partitions must be asserted pairwise disjoint in code. All candidate and baseline models train on exactly the same rows.

## Promotion gates (proposed; freeze before untouched evaluation)

### E1 prediction gate
- Goal-relative candidate beats the selected local-kernel baseline on untouched same-dynamics seeds for both MAE and RMSE; paired seed-bootstrap 95% upper bounds for candidate-minus-baseline must be below zero.
- Report changed-dynamics and alternate-observation paired intervals; neither may show a material regression (proposed upper bound <= +0.01 normalized error).
- Latent-quadratic ridge is secondary context, not the production comparator.

### E1 uncertainty/support gate
- Dedicated calibration partition only; nominal target coverage 90%, suggested acceptable empirical coverage 87–93%.
- Report sharpness/mean interval width; coverage alone is insufficient.
- Report calibration by action and state region, support rate, unsupported rate, and abstention/fallback rate.
- Candidate must not be less safe than production on unsupported/out-of-distribution queries. Unsupported candidate estimates must abstain/fallback.
- Do not inherit the historical local-kernel calibration multiplier (9.903114); independently calibrate each model.

### E2 shadow gate
- Candidate must not produce materially worse action rankings in supported regions.
- Disagreement and fallback behavior must be explainable and reproducible.
- No candidate-driven action changes occur in shadow mode.

### E3 policy gate
- Candidate-assisted policy must improve over unchanged production/model-only policy on fresh paired seeds; proposed lower 95% confidence bound for paired normalized goal-improvement must exceed +0.01.
- Must beat equal-budget random baseline and show nonzero, supported candidate-driven action changes.
- Changed-dynamics and alternate-observation policy intervals must have lower bounds >= -0.02 versus production.
- No material runtime, memory, model-size, or restart/persistence regression on the intended ordinary home-machine setup.

These are proposed criteria and must be recorded before the corresponding untouched evaluation is run. A failed gate means conditional/reject, not threshold tuning on test data.

## Scientific and operational safeguards

- The six-step exploratory return remains a finite-horizon proxy, not an optimal long-horizon value function.
- Prediction improvements do not imply better decisions; E3 policy outcomes are mandatory for promotion.
- Synthetic stress tests do not establish real-world transfer, autonomous representation discovery, or AGI.
- Preserve the existing estimator and all prior code/evidence. No production replacement or merge is implied by starting E.
- Each E increment must have automated tests, reproducible JSON evidence, exact-head CI/E2E validation, and an updated plan/results record.

## First implementation tasks

1. Add a dedicated E1 evaluator; do not modify the existing production estimator's behavior.
2. Export/reuse the frozen candidate fitting implementation without changing its feature map or ridge coefficient.
3. Fit local-kernel and goal-relative estimators on the same training rows.
4. Add candidate local-support diagnostics and an explicit abstention/fallback contract.
5. Calibrate each estimator on the dedicated calibration seeds.
6. Add tests for disjoint seeds, identical training target sets, frozen candidate parameters, no hidden-state access, support/abstention, calibration isolation, and deterministic JSON output.
7. Run exact-head CI/E2E and inspect the retained E1 artifact before making a promotion recommendation.

## Current decision

**No promotion. No production code change.** E1 is the active increment. E2 and E3 remain gated on E1 evidence.


## E1 implementation status (initial)

Implemented:
- `src/goal-relative-production-comparison.mjs`: fits the frozen goal-relative ridge candidate and the selected local-kernel estimator on the same training rows; calibrates each on separate held-out calibration rows; reports candidate support/fallback and paired per-seed prediction metrics.
- `test/goal-relative-production-comparison.test.mjs`: checks disjoint seed enforcement, frozen feature/ridge contract, shared training rows, independent calibration presence, paired output and fallback accounting.
- Candidate unsupported queries abstain and use the unchanged local-kernel estimate where it is supported. If neither estimator supports a query, that query remains uncovered and is counted; it is not silently assigned a candidate point estimate.
- Paired candidate-vs-production error is calculated on the production-supported query set; candidate-supported-only metrics and support/fallback rates are reported separately.

Pending:
- Exact-head CI/E2E.
- Full preregistered E1 run and artifact inspection.
- Audit of calibration coverage/sharpness, per-action support, paired intervals, and any implementation corrections.
- E2 shadow and E3 policy evaluation remain blocked until E1 review.
