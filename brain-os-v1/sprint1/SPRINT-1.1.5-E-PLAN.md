# Sprint 1.1.5-E — Goal-relative vs Production Estimator Head-to-Head

Status: **E1 promotion gate failed; E1.1 paired affine sensor normalization validated; E1.2 exact-head implementation, CI/E2E and untouched evidence validated. E1.2 conditional gate not fully passed due to over-coverage in two adequately sampled cells per estimator and underpowered far cells. No estimator promotion.**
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

Gate status after E1:
- Full preregistered E1 run and artifact inspection: complete.
- E1 dedicated CI evidence job: passed; exact artifact and metrics recorded below.
- E1 full Sprint 1 integration suite: one test-file syntax error was found and corrected in commit `c92284ae0f9b7572dddeb743cefe1c700cf9c71e`; exact-head CI/E2E rerun is in progress.
- E2 shadow and E3 policy evaluation: blocked because the E1 promotion gates failed. E1.1 diagnosis is next.


## E1 exact-head results — 2026-12-13

E1 full-seed comparison completed on source head `d4bd8e5b069751ba1e306d43ae763164fd7d2826`.

- BRAIN-OS CI run #49113446641: dedicated E1 estimator comparison job passed and retained artifact.
- E2E Research Validation #49113446637: all eight E2E unit/integration suites and benchmark-evidence retention passed.
- Artifact: `brain-os-sprint1-e1-evidence`, ID `16675971735`, SHA-256 `0b83bf76020b7744dd131231a861e5ccaa8c9ef1840fade26039c10c814388ce`.
- Full-seed runtime: 1.64 seconds in the GitHub runner.
- Protocol: training 32 seeds/2,560 targets; model selection 16/1,280; uncertainty calibration 24/1,920; validation 16/1,280; each untouched condition 24/1,920. All partitions disjoint. Both models use identical training rows and six-step return targets. Candidate feature map and ridge=0.1 remain frozen.

### Paired untouched prediction results

Candidate-minus-production; negative favours candidate. Paired seed-bootstrap 95% intervals.

| Condition | Metric | Production local-kernel | Goal-relative | Delta | 95% CI |
|---|---|---:|---:|---:|---:|
| Same dynamics | MAE | 0.110855 | 0.108061 | -0.002794 | [-0.005450, -0.000153] |
| Same dynamics | RMSE | 0.138869 | 0.137266 | -0.002305 | [-0.006175, +0.001679] |
| Changed dynamics | MAE | 0.152788 | 0.138755 | -0.014033 | [-0.017385, -0.010577] |
| Changed dynamics | RMSE | 0.192670 | 0.177162 | -0.015789 | [-0.019876, -0.011095] |
| Alternate observations | MAE | 0.209393 | 0.227845 | +0.018452 | [+0.004805, +0.032698] |
| Alternate observations | RMSE | 0.277312 | 0.319498 | +0.033317 | [+0.014846, +0.053645] |

- Same-dynamics MAE is statistically lower, but RMSE interval crosses zero; the preregistered requirement that both metrics improve fails.
- Changed-dynamics prediction is better on both metrics.
- Alternate-observation prediction is materially worse on both metrics.
- Validation partition (not the untouched test): MAE delta -0.010252, 95% CI [-0.012987,-0.007506]; RMSE delta -0.011893, CI [-0.017340,-0.006740].

### Support and uncertainty

- Candidate and production support rates matched exactly: same dynamics 99.74% (1,915/1,920); changed dynamics 98.85% (1,898/1,920); alternate observations 89.58% (1,720/1,920).
- Candidate had no supported queries outside production support. It fell back on 5, 22 and 200 queries respectively. Therefore it did not extend the current production support envelope.
- Dedicated calibration partition: production multiplier 9.2912; candidate multiplier 1.4859. Both achieved 90.05% aggregate calibration coverage on 1,919 supported samples (1,920 total).
- Candidate calibration by action ranged from 86.72% to 91.24%; action -1 was below the proposed 87% lower bound. By region: near 90.69%, middle 88.38%, far 93.33%.
- Untouched evaluation coverage exposed transfer weakness: candidate coverage 90.03% same dynamics, 78.56% changed dynamics, 63.78% alternate observations. Production coverage was 90.65%, 77.19%, and 73.20% respectively. Candidate intervals were narrower, but coverage degraded sharply under alternate observations; this is not calibrated transfer uncertainty.

### E1 decision

**E1 GATE FAILED — NO PROMOTION.**

- Same-dynamics prediction gate failed because RMSE did not show a conclusive paired improvement.
- Changed-dynamics prediction gate passed.
- Alternate-observation no-regression gate failed.
- Aggregate calibration coverage passed on its dedicated partition, but action-level and transfer evaluation reveal calibration fragility.
- Candidate support is no better than production.
- No policy/action-selection effect has been tested.

### Next increment: E1.1 — diagnose sensor-shift and uncertainty-transfer failure

Before E2 shadow or E3 policy evaluation:
1. Preserve the frozen E1 candidate and production model unchanged.
2. Diagnose alternate-observation latent/goal feature distribution shift and per-action residuals using a new diagnostic seed partition; do not retune on E1 untouched seeds.
3. Separate support failure from prediction failure: current support rate is shared, but candidate error is worse inside the shared supported set.
4. Evaluate whether uncertainty calibration degrades because residual scale changes by sensor/action/region; use new calibration and diagnostic seeds.
5. If a changed representation or sensor-normalization candidate is proposed, register it as a new candidate and give it fresh training/calibration/test partitions. Do not silently alter the frozen E1 candidate.
6. Re-run a fresh direct candidate-vs-production comparison before unblocking E2. E3 remains blocked until shadow diagnostics and all promotion gates pass.

No production estimator, planner, memory gate, or action-selection behavior changed.



## E1.1 — paired-observation sensor normalization (implemented; validation pending)

### Diagnosis and hypothesis

The E1 alternate-sensor path correctly re-encoded the goal with the alternate sensor mapping, but it still fed alternate observations through the PCA representation learned from base-sensor observations. Correcting the goal reference alone does not make the latent coordinates sensor-invariant. The E1 candidate's goal-relative features therefore operated on shifted latent coordinates, while its regression coefficients and support geometry had been learned in base coordinates.

This is a testable representation-shift hypothesis, not yet a confirmed causal explanation. E1.1 measures raw and aligned latent distributions and compares prediction and uncertainty on fresh seeds.

### New candidate: paired affine sensor normalization

- Keep E1's 10-feature goal-relative ridge candidate (ridge 0.1) frozen; do not modify its feature map or coefficients.
- Fit a separate affine map from alternate latent coordinates to base latent coordinates using paired base/alternate observations generated from identical seeded actions. The learner receives only the two encoded observation streams; no hidden simulator state is exposed.
- Fit the alignment map on its own partition only. Do not fit or recalibrate it on validation or untouched test seeds.
- Train the production local-kernel estimator and frozen goal-relative estimator on identical base-sensor training rows and six-step base-coordinate return targets.
- Calibrate each estimator independently on a disjoint paired alternate-sensor calibration partition after alignment.
- Evaluate raw alternate latents and aligned alternate latents on fresh paired held-out seeds. Report feature-distribution shift, affine fit residuals, support, MAE/RMSE, per-action/per-region residuals, interval width, and coverage.
- No production estimator, planner, memory gate, or action-selection changes.

### E1.1 preregistered partitions

| Partition | Seeds | Purpose |
|---|---:|---|
| Base training | 19500–19531 | Fit production and frozen candidate |
| Paired sensor alignment | 19600–19615 | Fit alternate-to-base affine map |
| Paired alternate calibration | 19700–19723 | Independent 90% uncertainty calibration |
| Paired alternate validation | 19800–19815 | Preflight only |
| Paired alternate untouched test | 19900–19923 | Final held-out comparison |

Each seed uses 80 exploratory transitions, horizon 6, gamma 0.85. All partitions are pairwise disjoint and fresh relative to E1. Both sensor streams use identical seeded actions, but hidden simulator state is never read by the learner.

### Decision gates

- Alignment fit residual must be reported and small; distribution alignment must be measured against the paired base observations from the same held-out trajectories, not merely compared with a different sample's mean.
- Candidate prediction must not materially regress against production after alignment; paired seed-bootstrap intervals are required for MAE and RMSE.
- Candidate uncertainty coverage must be within 87–93% on held-out alternate observations and no more than 3 percentage points below production.
- If the alignment gate fails, do not claim sensor normalization solved the weakness. If predictive or uncertainty gates fail, keep E2/E3 blocked and investigate nonlinear or non-identifiable sensor shift.
- A successful affine calibration establishes only transfer under this known paired linear sensor transformation; it is not evidence of unsupervised sensor discovery or real-world robustness.

### Implementation status

- Added src/sensor-shift-normalization.mjs with paired base/alternate observation collection, training-only affine alignment, independent calibration, raw-versus-aligned distribution diagnostics, per-action/per-region residual summaries, and paired bootstrap comparisons.
- Exported the existing frozen goal-relative model for reuse; its feature map and ridge coefficient are unchanged.
- Added src/run-sensor-shift-normalization.mjs and test/sensor-shift-normalization.test.mjs.
- Added exact-PR-head CI job retaining artifact brain-os-sprint1-e1-1-evidence.
- Exact-head CI/E2E and artifact review are pending. No E1.1 performance result is claimed yet.


## E1.1 — exact-head verification and decision

- Exact experiment head: `5188ba228dfc560c5fc61f4b67803be7f0c8dc78`.
- BRAIN-OS CI run #49116086769: **success**. E1.1 paired sensor normalization evidence job, E1 estimator comparison, Sprint 1 integration tests, and Sprint 1 end-to-end restart experiment all passed.
- BRAIN-OS E2E Research Validation run #49116086760: **success** (all eight E2E suites and retained evidence).
- E1.1 artifact: `brain-os-sprint1-e1-1-evidence`, ID `16676847695`, SHA-256 `9ce306e599dc62ccf4cd5d333221ec3ac37c0687998b5f5ce2bf3d4979aa8866`.
- Raw alternate latent scale ratios versus paired base latents were 2.265 and 0.345. The affine map fitted on 16 alignment seeds achieved fit RMSE approximately `1.16e-10`; held-out alignment RMSE on 24 untouched seeds was approximately `1.26e-10`.
- On the untouched alternate-sensor test, candidate MAE/RMSE improved from 0.220298/0.284099 before alignment to 0.118731/0.150769 after alignment. Aligned production MAE/RMSE were 0.123140/0.154376.
- Paired candidate-minus-production deltas: MAE -0.004410 (95% CI [-0.007250, -0.001336]); RMSE -0.003796 (95% CI [-0.006822, -0.000423]).
- Held-out aggregate uncertainty coverage: candidate 88.96%, production 90.00%; candidate was 1.04 percentage points lower, inside the preregistered 3-point tolerance.
- **Residual caveat:** candidate action/region coverage remains uneven (lowest reported subgroup coverage approximately 86.70%). Aggregate coverage passing is not sufficient to declare conditional calibration solved.
- E1.1 therefore passes the paired synthetic affine-sensor alignment and aggregate predictive/uncertainty gates, but does not demonstrate unpaired, nonlinear, or real-world sensor robustness. Do not unblock E2/E3 yet.
- Production estimator, planner, memory gate and action selection remain unchanged. PR #135 remains draft and unmerged.

### Next: E1.2 — conditional uncertainty calibration

Use a fresh calibration partition to estimate uncertainty scales by action and goal-relative region, with a conservative pooled fallback for sparse cells. Freeze the calibration before a new untouched confirmatory partition. Report subgroup sample counts, coverage and interval width; require aggregate and adequately powered subgroup coverage gates. Keep the candidate and production model frozen. If conditional calibration fails, investigate residual heteroscedasticity or abstention rather than widening every interval indiscriminately.


## E1.2 — conditional uncertainty calibration (implementation submitted; validation pending)

### Objective and frozen components

- Keep the E1.1 production local-kernel estimator and 10-feature goal-relative per-action ridge candidate (ridge 0.1) unchanged.
- Reconstruct both frozen estimators deterministically from the exact E1.1 training partition (19500–19531) and reconstruct the frozen paired affine sensor map from E1.1 alignment partition (19600–19615). These partitions are reused only to reproduce the frozen model/alignment; no E1.2 model or feature tuning is allowed.
- Calibrate uncertainty independently for each estimator using fresh paired alternate-sensor observations. For each supported calibration query, compute absolute standardized residual and group by first action × goal-relative region.
- Regions are fixed in advance: near radius <0.5; middle radius 0.5–<1.0; far radius >=1.0.
- If an action-region cell has fewer than 60 supported calibration samples, use the global pooled 90% residual quantile. Record the cell sample count and whether its multiplier came from its own cell or pooled fallback.
- Freeze all cell multipliers and fallback decisions before evaluating untouched test seeds. Report aggregate, per-action, per-region and 15 action-region-cell coverage and mean interval width, with sample counts. Underpowered test cells are descriptive only.

### E1.2 disjoint partitions

| Partition | Seeds | Purpose |
|---|---:|---|
| Frozen E1.1 training | 19500–19531 | Deterministically reconstruct frozen production and candidate estimators |
| Frozen E1.1 alignment | 19600–19615 | Deterministically reconstruct frozen alternate-to-base affine map |
| E1.2 calibration | 20000–20023 | Fit action × region scales and pooled fallback |
| E1.2 validation | 20050–20065 | Preflight diagnostics only; no recalibration |
| E1.2 untouched test | 20100–20123 | Final confirmatory coverage and sharpness |

Each seed uses 80 transitions, horizon 6 and gamma 0.85. Calibration, validation and untouched partitions are mutually disjoint and disjoint from E1.1 training/alignment. Test outcomes must not change multipliers.

### Decision rules

- Target coverage: 90%; report empirical coverage and mean interval width together.
- Aggregate candidate and production coverage target range: 87–93%.
- For action-region cells with at least 60 untouched supported samples, report coverage separately and require 87–93% as a conditional-calibration gate. Do not treat cells below 60 as passed; report them as underpowered and pooled.
- Report all 15 cells, including zero/low-count cells, calibration sample count, test sample count, selected calibration source and multiplier.
- Compare conditional interval widths against a pooled-only counterfactual so any coverage gain is not hidden by indiscriminate widening. Conditional calibration must not simply inflate all intervals.
- Candidate and production calibrations are independent. Unsupported queries remain unsupported and are excluded from coverage denominators but counted in support rates; no unqualified estimate is created.
- No estimator coefficients, features, training rows, support thresholds, planner, memory gate or action-selection behavior may change.

### Implementation

- Added `src/conditional-uncertainty-calibration.mjs`, `src/run-conditional-uncertainty-calibration.mjs` and `test/conditional-uncertainty-calibration.test.mjs`.
- Added an exact-PR-head CI evidence job that runs E1.2 and retains `brain-os-sprint1-e1-2-evidence`.
- Automated tests cover frozen estimator settings, hidden-state isolation, disjoint seed partitions, action-region reporting, pooled fallback and interval-width output.
- Exact-head BRAIN-OS CI #49118275364 and E2E Research Validation #49118275325 both succeeded on head `371a6ca23e5e72ae90c49ea54182629cc83f2501`. The E1.2 evidence artifact was inspected; see `SPRINT-1.1.5-E1.2-RESULTS.md`.

E2 shadow evaluation and E3 policy evaluation remain blocked until the E1 prediction and conditional-uncertainty gates are reviewed. No production change or merge is implied.


## E1.2 exact-head results and decision

- Results: [`SPRINT-1.1.5-E1.2-RESULTS.md`](./SPRINT-1.1.5-E1.2-RESULTS.md).
- Exact head: `371a6ca23e5e72ae90c49ea54182629cc83f2501`.
- BRAIN-OS CI #49118275364: **success**, including all Sprint 1 integration tests, the end-to-end restart experiment, E1, E1.1 and E1.2 evidence jobs.
- BRAIN-OS E2E Research Validation #49118275325: **success**, all eight suites and benchmark-evidence retention.
- Artifact ID `16677891836`, SHA-256 `98592057763e2bad07010f431cace1fd8885086545cdc99b1bc7175c8a9487c1`.
- Untouched aggregate coverage: production 91.39%, candidate 91.60%. Mean interval width: production 0.47777, candidate 0.45762. Candidate conditional width is 1.54% above its pooled-only counterfactual, within the predeclared 5% no-indiscriminate-widening bound.
- Candidate action-region coverage passed in 8/10 adequately sampled cells; two middle-region cells over-covered (action 0: 95.89%, n=146; action +1: 96.35%, n=137). Production also over-covered in two cells (action -0.5 middle: 95.95%, n=173; action +1 middle: 94.16%, n=137).
- No adequately sampled action-region cell under-covered below 87%. All five far-region cells used pooled fallback because calibration counts were only 13–32; their test counts were 8–19 per cell and are inconclusive.
- **Decision: E1.2 conditional-calibration gate not fully passed.** Aggregate and interval-width checks passed, but the strict 87–93% subgroup gate failed from over-coverage, and far-region calibration remains underpowered. E2/E3 remain blocked. Do not tune against E1.2 untouched seeds.
- Next: a fresh E1.2 follow-up should increase far-region calibration support and investigate middle-region over-coverage, keeping both estimators frozen and using new calibration/untouched partitions.


## E1.2.1 — conditional calibration refinement (implemented; exact-head evidence pending)

- Plan: [`SPRINT-1.1.5-E1.2.1-PLAN.md`](./SPRINT-1.1.5-E1.2.1-PLAN.md).
- E1.2 showed two middle-region over-coverage cells per estimator and insufficient far-region samples. E1.2.1 uses region-stratified conditional rollouts and 95% Wilson coverage intervals; E1.2 untouched seeds remain closed.
- Both estimators and the affine sensor map are reconstructed from the same frozen E1.1 training/alignment partitions. No coefficients, features, support thresholds, planner, memory gate or action-selection behavior change.
- New independent calibration/validation/test state pools use seed bases 21000/31000/41000, with 800/200/800 requested samples per action-region cell. Initial-state stratification is performed by the experiment harness; hidden state is not exposed to the learner.
- Added the E1.2.1 experiment module, runner, tests and exact-head CI evidence job. The runner reports per-cell support, calibration source, multipliers, coverage, Wilson intervals and interval-width comparison against pooled-only calibration.
- A cell passes only if its 95% Wilson interval lies entirely within 87–93%, with at least 700 supported calibration and test samples and at least 95% per-cell support. Borderline cells are inconclusive, not passes.
- Latest exact-head CI/E2E and artifact review are pending. E2/E3 remain blocked; no production change or merge is implied.


## E1.2.1 — exact-head results and decision

- Detailed evidence: [SPRINT-1.1.5-E1.2.1-RESULTS.md](./SPRINT-1.1.5-E1.2.1-RESULTS.md).
- Exact experiment source head: `c4948089347ded26965208efbd6f8e2f9c4fa4e6`.
- E1.2.1 dedicated CI evidence job passed in BRAIN-OS CI #49127197151; E1, E1.1, E1.2 and shared-core jobs passed. Sprint 1 integration tests passed. The full restart/evidence step was still running when results were recorded.
- E2E Research Validation #49127197161: success, all eight suites and benchmark-evidence retention passed.
- Artifact `brain-os-sprint1-e1-2-1-evidence`, ID `16682055078`, SHA-256 `02460bc6115e330014f89dd6d11cae36eac6f13ea7435062598a7ffca3cb0fbf`.
- Candidate aggregate coverage 89.17%, Wilson 95% CI [88.57%, 89.73%]; production 92.69%, [92.18%, 93.16%]. Candidate aggregate interval passed; production interval crossed the upper 93% bound.
- Both estimators had 91.83% overall support, but only 71–79% support in far cells. Far cells had 564–631 supported calibration samples and 568–632 supported test samples, below the 700-sample gate.
- Candidate confirmed over-coverage in action -1/near (99.12%), -0.5/middle (97.00%), +1/near (97.50%) and under-coverage in 0/middle (70.37%). Production confirmed over-coverage in -1/near (99.25%) and -0.5/middle (95.63%), and under-coverage in 0/middle (77.62%). Wilson intervals are in the results document.
- Decision: **E1.2.1 conditional gate failed**. The coarse 15-cell partition does not capture residual heterogeneity; the frozen support envelope also excludes a material fraction of far-region queries. Do not widen all intervals or change frozen estimators based on these results. E2/E3 remain blocked.
- Next diagnostic: analyze residuals against continuous goal radius, nearest-neighbour distance and effective local support within action-region cells, using fresh partitions. Separate conditional calibration quality on supported queries from support-envelope coverage.
