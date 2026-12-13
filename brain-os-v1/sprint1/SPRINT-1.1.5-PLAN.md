# Sprint 1.1.5 — Value representation and uncertainty decomposition

Status: Sprint 1.1.5-A/B and E1.1 have validated exact-head evidence; E1 failed its promotion gate, E1.1 validated paired affine normalization with subgroup calibration caveats, and E1.2 conditional calibration implementation, exact-head CI/E2E and untouched evidence are validated; its strict subgroup gate did not fully pass. Sprint 1.1.4 remains diagnostic, not a planner improvement. Keep PR #135 draft/open and model-only planning authoritative.

## Research question

Can a better representation of state-conditioned, action-conditioned multi-step value reduce held-out value error and produce uncertainty estimates whose scale and decomposition are meaningful, without adding planner gates or tuning acceptance thresholds?

The primary object under study is the learned value representation. Planner gating is frozen and remains in shadow mode; no new thresholds, confidence multipliers, or gating branches are introduced.

## Sprint 1.1.4 findings carried forward

- 1,920 six-step returns from 24 seeds; all five actions appeared in every seed. Gross action coverage is not the main failure.
- Local kernel MAE 0.128854 versus quadratic ridge 0.130778: only a 0.001924 advantage.
- Nominal uncertainty required a 9.903 multiplier to reach 90% empirical coverage.
- 0/144 same-dynamics memory proposals were accepted; ungated memory reduced mean goal improvement by 0.031898 versus model-only.
- Therefore do not widen retrieval, weaken confidence requirements, or add more policy gating. Diagnose target noise, representation bias and uncertainty decomposition first.

## Hypotheses

H1 — State representation mismatch: the current two-dimensional latent state and quadratic basis may omit goal-relative or action-conditioned structure needed to predict returns.

H2 — Continuation noise: exploratory continuation after the first action may add substantial return variance unrelated to the value of the first action.

H3 — Uncertainty conflation: a single residual/leverage scale mixes epistemic uncertainty (limited knowledge of the value function) with irreducible return variability (stochastic continuation and environment noise).

H4 — Local heterogeneity: value error and uncertainty miscalibration vary by state region and action even when aggregate action counts look adequate.

These are hypotheses to test, not assumptions that a richer model will win.

## Experimental design

### A. Diagnose the target before changing the estimator

For sampled state/action pairs, run repeated continuation rollouts from the same initial state and first action using independent continuation seeds. Record:
- mean discounted six-step return;
- within-state/action continuation variance;
- between-state/action variation;
- per-region and per-action absolute prediction error;
- residual autocorrelation by horizon step.

Compare the current exploratory continuation target with a fixed, declared continuation-policy target. Both are legitimate but different estimands; report them separately and do not silently substitute one for the other. The primary target remains the current six-step discounted return under exploratory continuation so comparisons with Sprint 1.1.4 remain interpretable.

### B. Improve the learned value representation

Retain the raw learned latent coordinates and add only transparent, predeclared candidate feature maps:
1. Current quadratic latent basis (baseline).
2. Goal-relative basis: latent state, goal displacement, squared terms and cross terms.
3. Action-conditioned basis: the goal-relative basis with explicit first-action interactions.

Do not expose hidden simulator state, equations, latent labels or future observations. Fit each discrete action value using the same training examples. Standardise features using training data only; regularise non-intercept terms. No feature selection on validation or test data.

Compare against the Sprint 1.1.4 local-kernel and quadratic-ridge baselines. Candidate selection is by cross-fitted held-out return MAE, with support coverage reported separately. Complexity and parameter count are reported; a more complex representation is not promoted solely for a tiny MAE gain.

### C. Separate epistemic and irreducible uncertainty

Implement a cross-fitted bootstrap ensemble of the selected value representation:
- Resample independent training seeds, not individual rows, to preserve within-seed dependence.
- Train ensemble members with identical feature definitions and frozen hyperparameters.
- Epistemic component: variance across ensemble mean predictions.
- Irreducible component: estimated conditional residual/continuation variance, stratified by state region and action.
- Total predictive variance: epistemic plus irreducible components, with any covariance/finite-sample correction explicitly documented.
- Report interval coverage, interval width, negative log likelihood or proper scoring rule, and calibration slope/intercept where applicable.

The decomposition must be evaluated on held-out seeds. Do not treat ensemble disagreement as a complete measure of uncertainty, and do not use the calibration split to refit the value model.

### D. Freeze before policy evaluation

Use disjoint seed partitions:
- Training and repeated-rollout diagnosis: seeds 14000–14023.
- Representation/model selection: seeds 14100–14111.
- Uncertainty calibration: seeds 14200–14211.
- Non-selective validation: seeds 14300–14307.
- Untouched same-dynamics paired evaluation: seeds 14400–14419.
- Changed-dynamics stress test: seeds 14500–14511.
- Alternate-sensor stress test: seeds 14600–14611.

The model, feature map, ensemble procedure and uncertainty calibration are frozen before the untouched evaluation. If implementation requires more training examples, increase training seeds only before opening any later split and record the protocol change.

## Comparators and controls

- Sprint 1.1.4 local-kernel estimator.
- Sprint 1.1.4 quadratic-ridge estimator.
- New selected value representation with a single fitted model.
- New selected representation with seed-bootstrap ensemble uncertainty.
- Model-only policy (authoritative control).
- Ungated memory policy (diagnostic negative control only).
- Equal-budget random policy.

All policy comparisons use paired seeds and identical environment-action budgets. Keep the existing planner gate and its parameters unchanged in shadow mode; do not allow it to alter actions during this sprint's value-model evaluation.

## Predeclared metrics

Prediction:
- MAE and RMSE of six-step return.
- Error by action, state region, return horizon and support-distance band.
- Supported-query rate and nearest-neighbour distance.
- Parameter count and training/runtime cost.

Uncertainty:
- 90% interval empirical coverage and mean interval width.
- Calibration slope/intercept and proper probabilistic score.
- Epistemic and irreducible variance separately, plus total variance.
- Coverage and sharpness by action and state region.
- Stability of decomposition across independent seeds.

Policy:
- Mean goal-distance improvement and paired difference versus model-only.
- Paired 95% confidence interval and per-seed win/tie/loss counts.
- Number of memory proposals and action changes, even though the gate is shadow-only.
- Equal-budget comparison with random.
- Same-dynamics and both transfer stress tests reported separately.

## Acceptance and stop rules

This sprint is primarily a value-learning research gate, not a planner promotion gate.

1. Representation promotion requires a meaningful held-out MAE improvement over both Sprint 1.1.4 baselines, with a paired seed-level interval excluding zero; otherwise retain the simpler baseline.
2. Uncertainty decomposition must improve calibration quality on untouched seeds without materially widening intervals to triviality. Report calibration and sharpness together.
3. Regional/action calibration must not conceal a severe subgroup failure behind aggregate coverage.
4. Results must be reproducible from the retained machine-readable artifact.
5. No claim of planning improvement is made unless a later, separately pre-registered planner experiment demonstrates positive paired improvement over model-only.
6. No merge to main without exact-head BRAIN-OS CI, E2E validation, retained evidence review and explicit user approval.

A failed or neutral result is useful: retain the simplest model and report which hypothesis was rejected. Do not tune against untouched seeds.

## Deliverables

- Reproducible target-variance diagnostic.
- Transparent goal-relative/action-conditioned feature maps.
- Seed-bootstrap ensemble with epistemic/irreducible uncertainty decomposition.
- Unit tests for seed separation, no hidden-state leakage, variance decomposition and deterministic restoration.
- Per-seed JSON evidence and concise results report.
- Exact-head CI and E2E Research Validation runs.
- Updated Sprint 1 implementation index and PR #135 evidence summary.

## Scientific boundary

This is a finite-horizon value-prediction experiment in a bounded synthetic environment. It is not an optimal long-horizon value function, real-world transfer evidence, autonomous representation invention, or AGI evidence.


## Sprint 1.1.5-A — repeated-rollout target-variance diagnostic

Implementation added on the existing Sprint 1 branch:
- `src/repeated-rollout-target-variance.mjs` recreates each environment from the same initial-state seed for every repeat and fixes the first action within each pair.
- Only the continuation action sequence changes, driven by a distinct deterministic continuation seed per repeat.
- The learner receives observations only; no hidden simulator state, transition equation or future observation is exposed.
- Each pair retains its seed, fixed first action, continuation seeds, every discounted return, mean return and population continuation variance.
- Aggregate evidence reports mean within-pair continuation variance, between-pair variance of pair means and pooled return variance. These are descriptive variance components; the output explicitly avoids claiming an exact causal decomposition.
- Default run: 24 initial-state/action pairs, 20 independent continuations per pair, six-step horizon, gamma 0.85 (480 rollouts total).
- The existing Sprint 1 runner now includes the full diagnostic object, including per-seed/per-repeat JSON evidence, in its machine-readable output. The planner, value estimators and action-selection path are unchanged.
- Automated tests cover fixed-seed reproducibility, repeated continuation seed uniqueness, finite/non-negative variance, output counts and invalid input rejection.

Status: implementation committed; exact-head CI/E2E and full runner artifact have not yet been inspected. No numerical target-variance result is claimed until that run completes.


## Sprint 1.1.5-B — state/action representation diagnostic

Implementation scope:
- Added `src/state-action-representation-diagnostic.mjs` and wired its complete result into `src/run.mjs`.
- Candidate 1: the existing two-dimensional latent quadratic basis, fitted separately for each discrete action (baseline matching the current per-action ridge form).
- Candidate 2: goal-relative displacement, curvature, radial-distance and radial interaction features, also fitted separately per action.
- Candidate 3: one pooled action-conditioned representation with explicit first-action and state/action interaction features.
- All feature standardisation is fitted on training seeds only; ridge regularisation excludes the intercept.
- Candidate selection uses only the selection partition. The selected candidate is refit on training seeds, then all three candidates and the selected model are evaluated on the untouched partition.
- A predeclared feature-group ablation is reported on the untouched diagnostic split as predictive association, not causal attribution.
- The diagnostic uses public observations encoded by the existing learned representation. It does not read hidden simulator state, change the existing value estimator, modify the planner or change action selection.

Seed protocol:
- Training: 16000–16031 (32 seeds).
- Model selection: 16100–16115 (16 seeds).
- Untouched evaluation: 16200–16223 (24 seeds).
- These partitions are mutually disjoint and do not reuse Sprint 1.1.5-A diagnostic seeds 14000–14023.
- Each seed produces six-step discounted goal-distance-reduction targets from 80 uniformly exploratory transitions; target horizon and discount remain fixed at 6 and 0.85.

Interpretation guardrails:
- Goal-relative coordinates are an affine re-expression of the latent coordinates for a fixed goal; quadratic terms may therefore be algebraically redundant. The added radial terms are the explicit test of whether goal-distance structure helps.
- The action-conditioned model is pooled across actions, unlike the action-specific baseline; its performance must be interpreted alongside parameter count and per-action MAE.
- No representation is promoted based on untouched results. The untouched partition is evaluation-only.
- This is a finite-horizon synthetic value-prediction diagnostic. It does not establish improved planning, real-world transfer, autonomous representation discovery or AGI.

Status: implementation committed to the Sprint 1 branch; exact-head tests, CI/E2E and retained runner artifact inspection are pending.


### Sprint 1.1.5-B — exact-head validation and retained evidence

- Validated PR head `ba17c77384e6889c213cd80852ee12d8ef9637b6`.
- BRAIN-OS CI run #49108295444 completed successfully. Sprint 1 integration tests, the end-to-end restart experiment and machine-readable evidence retention all passed.
- E2E Research Validation run #49108295443 completed successfully; all eight E2E test jobs passed.
- Downloaded and inspected artifact `brain-os-sprint1-evidence` (ID `16674105994`); the `stateActionRepresentation` object is present and includes the declared disjoint partitions and 5,760 observations (2,560 train; 1,280 selection; 1,920 untouched).

Untouched-seed results (24 seeds; 1,920 state/action targets):
| Representation | Features | MAE | RMSE |
|---|---:|---:|---:|
| Existing latent quadratic, per-action | 6 | 0.119658 | 0.150517 |
| Goal-relative, per-action | 10 | **0.105997** | **0.133482** |
| Pooled action-conditioned | 20 | 0.106551 | 0.134462 |

- Goal-relative reduced untouched MAE by about 11.4% and RMSE by about 11.3% versus the existing latent quadratic baseline.
- Action-conditioned reduced MAE by about 11.0% and RMSE by about 10.7% versus baseline, but did not outperform goal-relative on untouched seeds.
- Selection partition had marginally selected action-conditioned (MAE 0.107982 vs 0.108944 for goal-relative); untouched results reversed that small ordering. Do not select or promote a model using the untouched partition.
- Ablation of the selected action-conditioned model increased untouched MAE by 0.082813 when the goal-distance/radial feature group was zeroed, and by 0.014156 when state/action interaction features were zeroed. Removing the action main-effect alone changed MAE by only 0.000024. These are coefficient-zeroing predictive associations, not causal attribution or refitted ablation estimates.
- Diagnostic interpretation: goal-relative distance/radial structure is the clearest predictive signal for this task; action effects appear more useful through state/action interactions than as a constant action main effect. The richer action-conditioned model did not justify its extra feature count over the simpler goal-relative candidate on untouched data.
- The artifact reports pooled sample metrics, not per-seed paired confidence intervals. Therefore the numerical differences are descriptive; no statistical-significance claim is made.
- No estimator, planner, memory gate or action-selection behavior was changed. No AGI, real-world transfer or improved-control claim is supported.

Status: Sprint 1.1.5-B diagnostic implementation and exact-head validation are complete. Treat goal-relative representation as a promising research candidate only; do not replace/freeze the production estimator based on this single synthetic diagnostic. Next experiment should add per-seed paired metrics/uncertainty and test the compact goal-relative representation on a fresh preregistered seed set before any estimator change.


## Sprint 1.1.5-C — frozen goal-relative representation validation

### Preregistered design
- Freeze the 10-feature goal-relative per-action ridge candidate from Sprint 1.1.5-B as an evaluation-only model family. Feature map: intercept, goal-relative dx/dy, dx²/dy²/dx·dy, radius/radius², dx·radius and dy·radius. Ridge coefficient 0.1; standardisation is fitted on training rows only.
- Baseline: six-feature latent quadratic ridge fitted separately for each discrete action. Both models receive identical training examples and identical evaluation targets.
- Training seeds: 18000–18031. Same-dynamics evaluation: 18100–18123. Changed-dynamics evaluation: 18200–18223. Alternate-observation evaluation: 18300–18323. These partitions are mutually disjoint and do not reuse Sprint 1.1.5-A/B seeds.
- Each seed contributes 80 exploratory transitions; target horizon 6; discount 0.85. Same-dynamics, changed-dynamics and alternate-observation comparisons are paired by seed within their own condition.
- Report each seed's MAE and RMSE, paired candidate-minus-baseline deltas, mean paired delta, standard error, win/tie/loss counts, and deterministic 10,000-resample seed-level percentile bootstrap 95% intervals.
- Changed dynamics and alternate observations are separate transfer stress tests. They are not pooled with same-dynamics results.
- No test result may be used to change features, ridge strength, seed ranges, model family, or acceptance thresholds.

### Preregistered decision rule
- Same-dynamics reproducibility requires the upper endpoint of the paired 95% bootstrap interval to be below zero for both MAE and RMSE, and the candidate must win on MAE for at least 60% of paired seeds.
- Transfer non-regression requires the upper 95% bootstrap endpoint to be no greater than +0.01 for both MAE and RMSE under each stress condition.
- Only if both same-dynamics reproducibility and both transfer non-regression checks pass is the candidate eligible for a separate estimator-promotion review. This sprint itself never changes the production estimator.
- If any gate fails, retain the existing estimator and record the result without retuning on these evaluation seeds.

### Implementation status
- Added `src/goal-relative-validation.mjs`, which fits both frozen model families on the same training rows and evaluates all three predeclared conditions.
- Added `test/goal-relative-validation.test.mjs` for paired per-seed evidence, bootstrap interval shape, disjoint seed enforcement, and the no-production-change contract.
- Wired `goalRelativeValidation` into the existing runner JSON output.
- Exact-head tests, CI/E2E, full-run artifact inspection and numerical results are pending. Do not infer success from the earlier Sprint 1.1.5-B pooled metrics.


### Sprint 1.1.5-C — exact-head validation results (2026-12-13)

Validated head: `6fe9cc99da156d37869b0302fa60be734da19c22`.
- BRAIN-OS CI run #49109449831: completed successfully; Sprint 1 integration tests, end-to-end restart experiment and evidence retention all passed.
- E2E Research Validation run #49109449856: completed successfully; all eight E2E jobs passed.
- Retained artifact: `brain-os-sprint1-evidence`, artifact ID `16674233212`; parsed `goalRelativeValidation` from the JSON.
- Sample counts: 2,560 training targets (32 seeds); 1,920 targets in each evaluation condition (24 seeds × 80 steps). All four seed partitions are disjoint. Both models use the same per-condition targets. No hidden simulator state is used by the learner.

| Evaluation condition | Metric | Goal-relative | Baseline | Paired delta (candidate − baseline) | Seed-bootstrap 95% CI |
|---|---:|---:|---:|---:|---:|
| Same dynamics | MAE | 0.118436 | 0.144114 | -0.025678 | [-0.031430, -0.020426] |
| Same dynamics | RMSE | 0.147399 | 0.194676 | -0.047277 | [-0.063030, -0.033550] |
| Changed dynamics | MAE | 0.134893 | 0.160163 | -0.025270 | [-0.028787, -0.021876] |
| Changed dynamics | RMSE | 0.169633 | 0.198442 | -0.028809 | [-0.033587, -0.024015] |
| Alternate observations | MAE | 0.258115 | 0.356580 | -0.098465 | [-0.120420, -0.078681] |
| Alternate observations | RMSE | 0.372763 | 0.554118 | -0.181355 | [-0.222813, -0.140191] |

- Same dynamics: candidate won on MAE for all 24/24 seeds. Mean MAE improvement was 17.82%; RMSE improvement was 24.29%.
- Changed dynamics: candidate won on MAE for all 24/24 seeds. Mean MAE improvement was 15.78%; RMSE improvement was 14.52%.
- Alternate observations: candidate won on MAE for all 24/24 seeds. Mean MAE improvement was 27.61%; RMSE improvement was 32.73%.
- All preregistered numeric gates are reported as passing, including both metric CIs and the +0.01 transfer non-regression bounds.

### Independent design audit / promotion hold
Code review found an important qualification in the alternate-observation stress test: the candidate model's goal vector is encoded once using the base sensor mapping, while alternate-observation evaluation targets are constructed using the alternate sensor mapping. Therefore the candidate's goal-relative coordinates are not expressed relative to the alternate condition's own encoded goal. The alternate-observation scores are a useful fixed-model sensor-shift stress result, but they do not cleanly establish goal-relative representation transfer under a correctly transformed goal reference.

Decision: Sprint 1.1.5-C implementation and exact-head automated validation pass. Same-dynamics and changed-dynamics results are encouraging and reproducible within this preregistered synthetic experiment. Do **not** replace the production estimator yet. Before promotion, run a small follow-up with condition-correct goal encoding for alternate observations and an independent fresh replication (new seed ranges); keep the candidate frozen and do not tune against the already-opened evaluation seeds. No planner improvement, real-world transfer, or AGI claim is established.


## Sprint 1.1.5-C.1 — condition-correct goal reference and independent replication

### Preregistered correction and protocol
- Correct the alternate-observation evaluation so the frozen goal-relative model computes its feature reference by encoding the goal through the same sensor mapping used to produce that evaluation condition's observations and targets.
- Keep the 10-feature candidate coefficients, feature map, ridge strength (0.1), baseline, training data, and evaluation seed ranges from C unchanged for the correction-only reproduction. No fitting or tuning on evaluation seeds.
- Add a non-origin goal unit test. The default origin goal maps to a zero observation under both sensor mappings and would not expose a reference-mapping regression.
- Independent replication uses fresh, disjoint seed ranges: training 18400–18431; same dynamics 18500–18523; changed dynamics 18600–18623; alternate observations 18700–18723. Use the same fixed horizon (6), discount (0.85), 80 exploratory transitions per seed, paired per-seed metrics, and 10,000 seed-level bootstrap resamples.
- The independent replication is diagnostic only. No estimator/planner/action-selection changes and no promotion based on these results.

### Decision safeguards
- Report correction-only and fresh replication results separately; do not combine the old and new evaluation seeds.
- A passing corrected alternate-observation result is necessary for the earlier transfer claim to be considered, but it does not establish real-world transfer.
- Keep the production estimator unchanged pending a separate review.


### C.1 exact-head validation follow-up (13 Dec 2026)
- Corrected alternate-observation goal-reference mapping and added the non-origin regression assertion. The focused goal-relative tests passed in CI.
- E2E Research Validation run #49111478970 succeeded (all eight E2E suites); its artifact is historical E2E evidence and does not contain the Sprint 1 C.1 replication.
- BRAIN-OS CI run #49111478938 failed in the pre-existing full-runner integration test: 23/24 tests passed, while `repeated-rollout-target-variance.test.mjs` hit its hard-coded 120-second child-process timeout. The failure was ETIMEDOUT, not an assertion failure in the new goal-reference test.
- The full runner now performs both the original C evaluation and fresh C.1 replication; the runner integration-test timeout is increased to 300 seconds and now asserts the independent seed partitions are present in JSON. The Sprint 1 CI job has a 10-minute limit.
- C.1 replication is verified on exact head `b0679aeebb66d144ba76b19162477d9f261ff1b7`; see the completed evidence section below. No estimator promotion.


## Sprint 1.1.5-C.1 — exact-head replication verified

- Exact code head: `b0679aeebb66d144ba76b19162477d9f261ff1b7`.
- BRAIN-OS CI #49111925865 and E2E Research Validation #49111925851 completed successfully. Sprint 1 integration tests, full restart experiment, machine-readable evidence retention, and all eight E2E suites passed.
- Inspected Sprint 1 artifact `brain-os-sprint1-evidence`, ID `16675366689`, SHA-256 `750577451c0f3aa2483ff979dc59846eaf5c9c463aaaf1785e2ca36d795fcd5b`. Both C and C.1 result objects are present.
- Independent C.1 seed partitions: training 18400–18431; same dynamics 18500–18523; changed dynamics 18600–18623; alternate observations 18700–18723. Each evaluation condition contains 1,920 targets (24 seeds × 80 steps); partitions are disjoint.
- Independent replication paired deltas (candidate minus latent-quadratic ridge) and seed-bootstrap 95% CIs:
  - Same dynamics: MAE -0.019424 [-0.023066, -0.015849]; RMSE -0.025181 [-0.029701, -0.020546].
  - Changed dynamics: MAE -0.032166 [-0.037543, -0.026756]; RMSE -0.043953 [-0.053007, -0.035968].
  - Alternate observations: MAE -0.050036 [-0.060958, -0.039357]; RMSE -0.093400 [-0.119294, -0.069800].
- Candidate MAE wins: 24/24 same dynamics, 24/24 changed dynamics, 23/24 alternate observations. All six paired intervals are below zero. Condition-specific goal encoding is corrected and covered by a non-origin-goal regression test.
- C.1 is an offline predictive comparison only; production estimator, planner and action selection remain unchanged.

## Sprint 1.1.5-D — estimator promotion review

- Review document: [Sprint 1.1.5-D estimator promotion review](SPRINT-1.1.5-D-ESTIMATOR-PROMOTION-REVIEW.md).
- Decision: **CONDITIONAL — DO NOT PROMOTE**. The goal-relative candidate reproducibly beats the latent-quadratic ridge comparator on held-out predictive metrics, but that is not the selected production comparator. The existing action-value path selected local-kernel (selection MAE 0.128854 vs ridge 0.130778).
- The goal-relative candidate currently has no validated uncertainty calibration, local-support/abstention interface, or candidate-vs-production equal-budget policy evaluation. The existing multi-step estimator required a 9.903 uncertainty multiplier to reach 89.90% coverage against a 90% target; that multiplier must not be blindly reused.
- Existing policy evidence remains a caution: on 30 same-dynamics episodes, the production gate rejected all 144 proposals, reproducing model-only; ungated memory was worse. C.1 has not tested whether goal-relative predictions improve actions.
- No production code, estimator, planner, memory gate, or action-selection behavior changed. PR #135 remains draft/unmerged.
- Next: Sprint 1.1.5-E — direct frozen goal-relative vs selected local-kernel comparison, dedicated uncertainty/support calibration, then fresh equal-budget paired policy evaluation. No promotion until every gate is passed.


## Sprint 1.1.5-E — started

See `SPRINT-1.1.5-E-PLAN.md` for the preregistered staged plan.

- E1 directly compares the frozen 10-feature goal-relative ridge candidate (ridge 0.1) against the selected local-kernel production estimator using identical training rows, target definitions, action coverage and seed budgets. Latent-quadratic ridge is secondary only.
- Fresh partitions: training 18800–18831; model selection 18900–18915; uncertainty calibration 19000–19023; validation 19100–19115; untouched same dynamics 19200–19223; changed dynamics 19300–19323; alternate observations 19400–19423. All are required to be disjoint from prior sprint seeds.
- Both models receive separate held-out uncertainty calibration. Candidate must expose action-specific local support and abstain/fallback when unsupported.
- E2 shadow evaluation and E3 equal-budget paired policy evaluation are gated on E1 results. Prediction accuracy alone cannot promote the estimator.
- No production estimator, planner, memory gate, or action-selection behavior changes. PR #135 remains draft/unmerged.


## Sprint 1.1.5-E — E1 completed; E1.1 follow-up required

- Full direct comparison against selected local-kernel production estimator completed; detailed results and artifact reference are in `SPRINT-1.1.5-E-PLAN.md`.
- Exact E1 source head `d4bd8e5b069751ba1e306d43ae763164fd7d2826`; CI #49113446641 E1 job passed; E2E #49113446637 all suites and evidence retention passed. Artifact ID 16675971735.
- Same-dynamics MAE improved with paired 95% CI below zero, but RMSE CI crossed zero. Changed-dynamics MAE/RMSE improved. Alternate-observation MAE/RMSE materially worsened.
- Candidate support matched production exactly (99.74%, 98.85%, 89.58%); it did not extend support. Candidate uncertainty achieved 90.05% on calibration but held-out coverage fell to 78.56% changed-dynamics and 63.78% alternate observations.
- **E1 gate failed; do not promote.** E2 and E3 are blocked.
- Next: E1.1 diagnose sensor-shift feature/residual distribution and uncertainty-transfer failure on new seeds. Preserve the frozen candidate and production estimator; any new variant requires new disjoint partitions.



## Sprint 1.1.5-E1.1 — sensor-shift normalization

- E1 identified a real transfer failure: goal-relative candidate error and uncertainty coverage degrade on alternate observations, despite support parity with production.
- Root-cause hypothesis: the alternate goal reference was corrected in C.1, but alternate sensor observations are still transformed by a PCA representation learned on base-sensor observations. The candidate's coordinate-dependent features are not sensor-invariant.
- Added a separate E1.1 experiment: fit an affine alternate-to-base latent alignment using paired observation streams on a dedicated calibration partition, with identical seeded actions and no hidden-state access.
- Keep the frozen candidate and production estimator unchanged; evaluate alignment on fresh disjoint seeds and independently recalibrate both estimators.
- E2 shadow and E3 policy evaluation remain blocked until exact-head E1.1 prediction and uncertainty gates pass.


### E1.1 exact-head verification (13 Dec 2026)

- Exact head `5188ba228dfc560c5fc61f4b67803be7f0c8dc78`: BRAIN-OS CI #49116086769 and E2E Research Validation #49116086760 both succeeded. E1.1, E1, full Sprint 1 integration/restart, and all eight E2E suites passed.
- E1.1 artifact ID `16676847695`; held-out paired affine alignment reduced the frozen candidate's alternate-sensor MAE/RMSE from 0.220298/0.284099 to 0.118731/0.150769. Aligned candidate beat production by paired MAE delta -0.004410 (95% CI [-0.007250,-0.001336]) and RMSE delta -0.003796 ([-0.006822,-0.000423]).
- Aggregate held-out coverage was 88.96% candidate vs 90.00% production. Some action/region subgroups remain around 86.70%; conditional uncertainty calibration remains open.
- E1.1 validates paired affine normalization only for this synthetic linear sensor transformation. Unpaired/nonlinear sensor shift is untested. E2/E3 remain blocked. No production estimator or action-selection changes.
- Next: E1.2 conditional calibration using fresh calibration and untouched confirmatory seed partitions, frozen before test.


## Sprint 1.1.5-E1.2 — conditional uncertainty calibration (13 Dec 2026)

- Added action × goal-relative-region uncertainty scales for the five actions and near/middle/far regions, calibrated independently for production and candidate.
- Fixed region boundaries: near <0.5, middle 0.5–<1.0, far >=1.0. Cells with fewer than 60 calibration samples use the global pooled 90% residual quantile; every cell records its sample count and source.
- Frozen E1.1 training/alignment partitions are deterministically reused only to reconstruct the unchanged estimators and affine map. Fresh E1.2 calibration seeds 20000–20023, validation 20050–20065 and untouched test 20100–20123 are disjoint.
- New code, tests, runner and exact-head artifact job are committed on PR #135. Exact-head CI/E2E and untouched artifact review are pending; no E1.2 calibration result is claimed yet.
- Required evidence: aggregate, action, region and all 15 action-region subgroup coverage and mean interval width; support/sample counts; pooled fallback frequency; candidate vs production; compare interval widths against pooled-only fallback.
- Estimator weights/features, planner, memory gate and action selection remain unchanged. E2/E3 remain blocked pending E1.2 review; PR #135 remains draft/unmerged.


## Sprint 1.1.5-E1.2 — exact-head decision (13 Dec 2026)

- Detailed evidence: [`SPRINT-1.1.5-E1.2-RESULTS.md`](./SPRINT-1.1.5-E1.2-RESULTS.md).
- Exact head `371a6ca23e5e72ae90c49ea54182629cc83f2501`: BRAIN-OS CI #49118275364 and E2E Research Validation #49118275325 both succeeded.
- E1.2 artifact ID `16677891836`; SHA-256 `98592057763e2bad07010f431cace1fd8885086545cdc99b1bc7175c8a9487c1`.
- Aggregate coverage passed (91.39% production, 91.60% candidate); candidate mean interval width 0.45762 versus production 0.47777. Candidate conditional width was only 1.54% above its pooled-only counterfactual.
- Conditional subgroup gate did not fully pass: two adequately sampled middle-region cells over-covered above 93% for each estimator. All five far cells used pooled fallback due to sparse calibration samples (13–32); untouched counts per far cell were 8–19.
- No adequately sampled cell fell below 87%; however over-coverage and far-region underpowering mean conditional calibration is not yet resolved. Do not tune on E1.2 untouched seeds.
- E2 shadow and E3 policy evaluation remain blocked. No estimator, planner, memory-gate or action-selection changes; PR #135 remains draft/unmerged.
- Next: collect fresh far-region calibration data and investigate middle-region over-coverage with both estimators frozen, then freeze calibration before another untouched evaluation.


## Sprint 1.1.5-E1.2.1 — conditional calibration refinement (13 Dec 2026)

- E1.2 passed aggregate coverage but failed conditional calibration: two adequately sampled middle cells over-covered for each estimator, and all far cells used pooled fallback with only 13–32 calibration samples.
- Started E1.2.1 without tuning on E1.2 untouched seeds. Both estimators, candidate feature map, ridge coefficient, production kernel settings, sensor alignment, planner and action selection remain frozen.
- New region-stratified conditional experiment requests 800 calibration, 200 validation and 800 untouched test samples per each of 15 action-region cells. It reports 95% Wilson intervals and distinguishes confirmed over/under-coverage from inconclusive estimates.
- Per-cell pass requires the entire 95% interval within 87–93%, at least 700 supported calibration/test samples and at least 95% support. Aggregate intervals and no-indiscriminate-widening are also gated.
- Code, tests, runner and exact-head artifact workflow are on PR #135. Exact-head validation and evidence review pending. E2/E3 remain blocked; no production changes and no merge.


## Sprint 1.1.5-E1.2.1 — exact-head result (13 Dec 2026)

- Detailed evidence: [SPRINT-1.1.5-E1.2.1-RESULTS.md](./SPRINT-1.1.5-E1.2.1-RESULTS.md).
- E1.2.1 source head c4948089347ded26965208efbd6f8e2f9c4fa4e6; artifact ID 16682055078. Dedicated evidence job passed; E2E run #49127197161 passed all suites. Full Sprint 1 restart job was still in progress at result capture.
- Candidate aggregate coverage 89.17% (95% Wilson [88.57%, 89.73%]); production 92.69% ([92.18%, 93.16%]). Candidate aggregate passed; production was inconclusive against the strict 87–93% Wilson-interval gate.
- Far-region support was only 71–79%, leaving 564–631 supported calibration samples and 568–632 supported test samples per cell. The 700-sample gate was not met.
- Confirmed over-coverage and under-coverage coexist inside the 15 action-region cells, including candidate action 0/middle at 70.37% and candidate action +1/near at 97.50%. The coarse action × near/middle/far partition is insufficient.
- **Decision: E1.2.1 gate failed; no estimator promotion.** The next diagnostic must measure residuals against continuous goal radius, nearest-neighbour distance and effective local support, and distinguish calibration error from unsupported far-region queries. Use new seed partitions; do not tune on E1.2.1 untouched samples.
- E2/E3 remain blocked. No production estimator, planner, memory gate or action-selection changes; PR #135 remains draft/unmerged.
