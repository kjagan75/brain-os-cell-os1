# Sprint 1 — Integrated continuously learning loop

Status: first implementation on an isolated feature branch; not merged.

## Reuse decisions

- Reuses the existing E2E-4 incremental PCA implementation for an unsupervised compact representation.
- Reuses the existing Node.js SQLite runtime capability and WAL mode; no new database or native dependency.
- Reuses held-out seeds, explicit baselines and retained negative comparisons.
- Does not duplicate E2E-10 hidden-variable, missingness, calibration or Bayesian intervention modules.
- Keeps the pre-existing scalar BrainAgent untouched. This increment is a separate multi-sensor path pending validation.

## Integrated loop

1. Observe: four raw sensor channels from a two-factor synthetic environment; hidden simulator state is never passed to the agent.
2. Represent: PCA learns two factors from bootstrap sensor observations; no latent labels are supplied.
3. Remember: each experience, retrieval reference and model snapshot is committed to SQLite in one transaction.
4. Predict: an online two-output latent dynamics model predicts the next representation and tracks residual variance.
5. Experiment: evaluate five bounded candidate actions using predicted goal distance plus an uncertainty cost.
6. Act: apply the selected action to the environment.
7. Evaluate: compare held-out prediction with a persistence baseline and report paired-seed learned-policy versus deterministic-random outcomes.
8. Learn: update model weights from the observed next sensor state and persist the updated model.

## Validation contract

- Representation: 4 observed channels to 2 learned factors; PCA is fit only on bootstrap experience.
- Prediction: compare against a persistence predictor on separate held-out seeds.
- Policy: 20 held-out episodes; report learned-versus-random outcomes without assuming a win.
- Persistence: close/reopen SQLite; check model, representation and experience restoration plus additional post-restart updates.
- No simulator hidden state, equations or future observations enter learner calls.
- All actions are bounded; no external model or network dependency.

## Known limitations

This is a small synthetic system and not AGI evidence. PCA is a batch bootstrap representation in this increment; fully online representation adaptation and stability are future work. The linear latent predictor is intentionally simple; nonlinear model promotion requires held-out evidence. Memory retrieval now supplies a bounded residual correction to prediction and candidate-action scoring. The correction is enabled only for close matches; broad retrieval was empirically harmful on held-out transitions, so the default policy abstains when support is weak. Goal-policy performance may be weaker than random and must be reported honestly.


## Exact-head validation evidence

Validated feature commit: 661c8f4ff785efc26ec862fd6c3096c400285950.

- BRAIN-OS CI run #49082978151: passed, including all 5 Sprint 1 tests and the runnable restart experiment.
- E2E Research Validation run #49082978164: passed; the existing E2E-4 through E2E-10 regression/evidence workflow remains green.
- Learned representation: 4 raw sensor channels compressed to 2 factors; explained variance 1.0 on the declared synthetic bootstrap set.
- Held-out prediction: 100 transitions; latent MAE 0.037276 versus persistence baseline 0.167924 (about 77.8% lower error).
- Held-out control: 20 paired seeds, 35 actions per episode. Mean goal-distance improvement was 0.746582 for the learned policy versus 0.580979 for deterministic random actions; learned policy had greater improvement on 20/20 seeds. Paired mean improvement difference was 0.165603, 95% paired t interval [0.129743, 0.201463].
- Continual learning and restart: 260 bootstrap updates/experiences grew to 500 online; restart restored the 500-update model and 500 experiences; 60 more updates persisted after restart (560 total).

These results are limited to one deterministic synthetic environment and one stable zero-state goal. They do not establish cross-domain generalisation or AGI.

## Remaining Sprint 1 work

- Improve the retrieval metric and residual estimator: the current memory correction has not beaten the model-only predictor on held-out transitions or changed goal-transfer decisions.
- Reuse the existing E004.1P SQLite semantic knowledge store in the same cognitive loop; do not create a second semantic store.
- Test changed dynamics and surface-variable transfer with untouched held-out tasks.
- Add online representation adaptation and stability/forgetting checks.
- Profile CPU, RAM, database growth and per-episode latency on ordinary home hardware.


## Sprint 1.1 — Memory-informed prediction and goal transfer

Status: partial implementation validated; memory benefit gate not passed. No merge to main.

### Implementation

- Episodic retrieval returns prior latent state, action and next latent state.
- For a retrieved transition, recompute its residual against the current dynamics model; combine residuals with distance weights and a bounded correction.
- Candidate action scoring calls the same memory-aware predictor, so memory is on the prediction/planning path rather than trace-only.
- Out-of-support queries abstain. The default gate is max latent/action distance 0.10 with bandwidth 0.04.
- Held-out evaluation sweeps wide, medium and tight retrieval gates. No extra storage system or E2E-10 duplicate was introduced.

### Exact-head validation

Feature head: 51daf2202a9963f30978464b1d287322878d07fb.

- BRAIN-OS CI #49084012713: success. Seven Sprint 1 tests passed; end-to-end runner and evidence artifact passed.
- BRAIN-OS E2E Research Validation #49084012697: success; all eight E2E-4 through E2E-10 experiment test suites and historical benchmark/evidence job passed.
- Artifact: `brain-os-sprint1-evidence`, run #49084012713.

### Measured memory results

On 100 held-out transitions (seed 9001):

| Predictor | Latent MAE | Retrieved per step |
|---|---:|---:|
| Dynamics model only | 0.037276 | — |
| Wide memory gate (0.45) | 0.050091 | 4.93 |
| Medium memory gate (0.20) | 0.042366 | 2.85 |
| Tight memory gate (0.10) | 0.037276 | 0 |
| Very tight gate (0.05) | 0.037276 | 0 |
| Persistence baseline | 0.167924 | — |

Wide and medium retrieval increased held-out error; the default tight gate abstains on this test distribution and therefore avoids degrading the model. A deliberately supported exact-memory query does change the prediction, while an out-of-radius query abstains. This proves the mechanism is connected, not that it improves generalisation.

### Goal-transfer results

Two new equilibrium goals were evaluated over 20 paired seeds each, with 35 actions per episode. Dynamics and sensor mapping were unchanged.

- Positive equilibrium: memory and model-only mean distance improvement 0.692962; random 0.693279. Memory beat random on 8/20 seeds.
- Negative equilibrium: memory and model-only mean improvement 0.768496; random 0.698002. Memory beat random on 12/20 seeds.
- Memory and model-only action policies were identical on all 40 paired episodes. No memory-driven transfer benefit was demonstrated.

This is goal transfer within the same synthetic dynamics, not transfer to changed dynamics, new sensor mappings or a real environment. The correct result is partial: the system can use episodic residuals under close support and abstain outside it, but the current retrieval method has not earned promotion as a performance improvement.

### Sprint 1.1 follow-up gates

1. Improve state/action similarity and residual estimation using disjoint retrieval calibration and held-out test sets.
2. Require memory-assisted prediction to improve or remain non-inferior on held-out data before widening the retrieval gate.
3. Demonstrate memory changes at least one action decision and improves task success against model-only and equal-budget random policies.
4. Add changed-dynamics transfer and sample-efficiency tests.
5. Integrate semantic facts through the existing E004.1P knowledge store only after defining a shared database/adapter boundary; do not create another semantic store.


## Sprint 1.1.1 — Reliability-aware episodic retrieval (implementation in validation)

- Retains the existing SQLite episodic store and memory-informed action path.
- Replaces support-count-only shrinkage with an uncertainty-aware local residual estimator.
- Recomputes retrieved residuals against the current dynamics model, measures weighted residual dispersion and effective sample size, and shrinks corrections when nearby memories disagree.
- Reliability is support reliability multiplied by local consistency, capped at 0.75. Corrections remain bounded by the existing correction cap.
- Exposes effective sample size, residual dispersion, support reliability, consistency reliability and final memory reliability.
- Adds a regression test requiring contradictory local episodes to receive lower reliability than consistent episodes.

### Exact-head validation and measured outcome
- BRAIN-OS CI run #49085848091: success. Sprint 1 integration tests, including the new contradictory-memory reliability test, passed; the end-to-end restart experiment and evidence artifact passed. Shared-core regression and E005.1 baseline report also passed.
- E2E Research Validation run #49085848093: success; all eight E2E-4 through E2E-10 test suites and benchmark evidence job passed.
- On the same 100-transition held-out seed (9001), model-only MAE remained 0.037276. Reliability-aware memory MAE was 0.049790 with the wide gate (4.93 retrieved/step) and 0.049468 with the medium gate (2.85 retrieved/step); tight and very-tight gates abstained on all cases and matched model-only. Thus the new shrinkage slightly reduced the wide-gate error versus the prior 0.050091, but the medium-gate error became worse than the prior 0.042366. Neither beats model-only.
- Goal-transfer policies remain identical between memory and model-only on all 40 paired episodes. No memory-driven action benefit was demonstrated.

Status: partial implementation and regression validation passed; the performance gate has NOT passed. The test seed above is a diagnostic reproduction of the existing held-out benchmark, not an independent calibration/test protocol. Disjoint calibration and untouched test seeds, equal-budget action comparisons, changed-dynamics transfer and home-machine profiling remain open. This sprint must not be marked complete or promoted as a performance improvement.


## Sprint 1.1.1 — disjoint calibration, frozen retrieval and transfer evaluation

### Experimental protocol implemented
- Candidate retrieval metrics independently vary latent-dimension weights, action-distance weight, maximum retrieval radius and kernel bandwidth (81 configurations).
- Retrieval memory is populated only from a declared calibration-memory seed set. Separate calibration-query seeds rank candidates; a disjoint validation seed set selects among the top 12. The selected configuration is frozen before final testing.
- Untouched test seeds evaluate prediction MAE and paired goal-directed policies. Memory-assisted, model-only and random policies use the same episode seeds and action-step budget.
- Each paired rollout records whether memory changes the selected action, how many steps memory is active, and the difference in final goal-distance improvement.
- Adds synthetic changed-dynamics and alternate-sensor-mapping stress tests. These are reported separately from same-environment held-out tests.
- Candidate action scoring and prediction use the same frozen retrieval configuration; model-only disables memory for the chosen action. Random uses the same episode length and environment interaction budget.

### Interpretation rules
- The calibration memory bank, calibration queries, validation and final test use non-overlapping seed ranges.
- Final test results do not feed back into candidate selection.
- A memory prediction improvement alone is insufficient: memory must change actions and improve paired task outcomes to establish a planning benefit.
- Changed-dynamics and changed-sensor tests are synthetic transfer tests, not evidence of real-world generalisation.
- If the frozen configuration abstains or loses to model-only, report the negative result; do not retune on final test seeds.

### Frozen configuration and final evidence

Seed partitions are disjoint:
- Calibration memory: 13000–13007 (320 stored transitions).
- Calibration queries: 13100–13107.
- Validation: 13200–13207.
- Untouched same-dynamics test: 13300–13319.
- Changed-dynamics test: 13400–13411.
- Alternate-sensor test: 13500–13511.

81 candidates were ranked on calibration queries; the top 12 were compared on validation. The selected configuration was frozen before any final test:
- Latent state weights: [1, 1]
- Action-distance weight: 0.05
- Maximum retrieval radius: 0.45
- Kernel bandwidth: 0.08
- Maximum retrieved episodes: 5

Validation MAE: model-only 0.084556; memory-assisted 0.041400.

### Untouched same-dynamics prediction and policy results

Prediction, 800 transitions across 20 seeds:
- Model-only MAE: 0.081450.
- Memory-assisted MAE: 0.043700 (46.3% lower error).
- Mean retrieved episodes per transition: 4.904.

Paired goal-control evaluation, 20 seeds × 35 steps = 700 environment actions per policy:
- Mean goal-distance improvement: memory 1.220347; model-only 1.226303; random 0.836077.
- Memory changed 107/700 decisions, affecting all 20 episodes; memory was active in 690/700 steps.
- Memory beat random on 20/20 episodes, but beat model-only on 0/20.
- Mean paired memory-minus-model improvement: -0.005956; 95% paired t interval [-0.008390, -0.003523].

Interpretation: retrieval materially improves one-step prediction on this held-out distribution and changes action choices, but those changes slightly and consistently reduce task improvement versus the model-only controller. Prediction gains have not translated into better planning.

### Changed-dynamics and sensor-mapping stress tests

Changed dynamics (12 seeds × 35 steps):
- Prediction MAE: model-only 0.132778; memory 0.126252 (4.9% lower error).
- Mean goal improvement: memory 1.000160; model-only 1.224634; random 1.088492.
- Memory changed 106/420 action decisions across 8/12 episodes; it beat model-only in 0/12 episodes (4 ties, 8 losses).
- Mean paired memory-minus-model improvement: -0.224474; 95% interval [-0.339821, -0.109127].

Alternate sensor mapping (12 seeds × 35 steps):
- Prediction MAE: model-only 0.127897; memory 0.131648 (2.9% worse).
- Mean goal improvement: memory 1.295004; model-only 1.374375; random 0.833970.
- Memory changed 209/420 action decisions across 11/12 episodes; it beat model-only in 2/12 episodes (1 tie, 9 losses).
- Mean paired memory-minus-model improvement: -0.079371; 95% interval [-0.132008, -0.026733].

These are bounded synthetic stress tests. Changed-dynamics prediction improves slightly but control deteriorates; alternate sensor mapping worsens both memory prediction and memory-assisted control. This does not establish robust transfer.

### Exact-head validation
- BRAIN-OS CI #49087021950: success, including all 9 Sprint 1 tests and the full end-to-end runner/evidence artifact.
- E2E Research Validation #49087021986: success; all eight E2E-4 through E2E-10 test suites and benchmark evidence passed.
- Final implementation commit: 3720b7f2bab912d28a75d8f68c579a0235be4dd0.

### Decision and next step
Sprint 1.1.1 is implemented and its evaluation protocol passed CI, but the memory-to-planning acceptance gate has NOT passed. The next increment should be action-level memory gating/utility calibration, trained only on a separate action-calibration split and frozen before another untouched paired policy test. Do not retune on these final seeds. Preserve the current result as a negative control and keep the PR draft/unmerged.


## Sprint 1.1.2 — Action-level memory utility gating (implementation under validation)

### Why this increment exists
Sprint 1.1.1 showed that lower one-step prediction error did not translate into better control. On the untouched same-dynamics set, memory changed 107/700 actions but lost to model-only on all 20 paired episodes. Under changed dynamics and alternate sensors, control also deteriorated. Retrieval confidence and prediction accuracy therefore cannot be treated as evidence that a memory-driven action is useful.

### Implementation
- Adds an independent action-level gate; the Sprint 1.1.1 predictor and frozen retrieval settings are not modified.
- For each memory-proposed action, compute its regret under the base dynamics model relative to the model-only selected action. The gate accepts a memory action only when this base-model regret is within a calibrated threshold.
- Calibrate candidate thresholds on fresh action-calibration seeds; shortlist on disjoint validation seeds; freeze one threshold before untouched paired policy tests.
- Compare gated memory, ungated memory, model-only and equal-budget random policies. Record proposed/accepted/rejected action changes and per-episode outcomes.
- Repeat on synthetic changed-dynamics and alternate-sensor stress splits. All evaluation policies use the same episode length and environment interaction budget.
- The full experiment is wired into the existing Sprint 1 runner and retains the existing SQLite store.

### Interpretation guardrails
- The gate is a calibrated base-model regret constraint, not yet a learned causal value function. It asks whether a memory-proposed action remains defensible under the independently maintained model.
- A test-set win is not assumed. The performance gate passes only if gated memory beats model-only and equal-budget random on untouched same-dynamics outcomes.
- Transfer stress tests are reported separately; no real-world generalisation or AGI claim is implied.
- Preserve Sprint 1.1.1 results as a negative control. Do not tune on test seeds or merge without explicit user approval.

### Current status
Implementation and regression tests have been added to the existing PR #135 branch. Exact-head BRAIN-OS CI, E2E Research Validation, and full runner evidence are pending. Threshold and policy outcome numbers must be populated from the completed exact-head run; until then the Sprint 1.1.2 performance gate remains unproven.


### Sprint 1.1.2 — measured outcome (exact-head BRAIN-OS CI)

Exact implementation head: `988a189554ebbab5ff7f069ebf8a127245b8cd2b`.
- BRAIN-OS CI #49088218276: success. Sprint 1 tests passed; the full Sprint 1 runner completed and retained the machine-readable evidence artifact.
- The calibration/validation/test/stress seed partitions are disjoint; the threshold was frozen before test. The runner used equal 35-step episode budgets.
- Calibration ranked threshold 0.0025 first (mean improvement 2.257879); validation selected threshold 0 (mean improvement 1.032246). The frozen threshold was therefore zero.
- Untouched same-dynamics test (20 paired seeds): gated memory mean improvement 1.861250; model-only 1.861250; ungated memory 1.847991; equal-budget random 1.468666.
- The gate rejected all 88 proposed memory action changes (0 accepted); gated memory therefore exactly reproduced model-only outcomes. Ungated memory changed 123/700 actions and lost to model-only on all 20 episodes; mean paired delta -0.013259, 95% t interval [-0.017520, -0.008998].
- Changed dynamics (12 seeds): ungated memory 0.927232 vs model-only/gated 1.107496; the gate rejected all 22 proposed changes.
- Alternate sensors (12 seeds): ungated memory 1.058140 vs model-only/gated 1.137424; the gate rejected all 52 proposed changes.
- Gated memory beat random on the same-dynamics set, but so did model-only. It did not beat model-only, and it did not accept a single memory-driven action.

Interpretation: the conservative gate prevented the measured degradation caused by ungated memory, but it did so by abstaining on every proposed action. Sprint 1.1.2's memory-utility benefit gate has NOT passed. The experiment demonstrates safe fallback to the base controller, not useful memory-driven planning. A next increment must learn a separate action-value/utility estimator from observed action outcomes rather than rely only on base-model regret. E2E Research Validation remains a separate required regression check; do not merge.


## Sprint 1.1.3 — Multi-step action utility (measured; acceptance failed)

- Replaced one-step utility targets with discounted six-step goal-distance return, conditioning on the first action and using exploratory continuation.
- Added per-action local support and held-out uncertainty calibration. The calibrated multiplier was approximately 9.78; empirical coverage was approximately 90%.
- On 30 untouched same-dynamics episodes, the gate accepted 0 of 150 proposals and reproduced model-only. Ungated memory underperformed model-only. Changed-dynamics and alternate-sensor tests also used model-only fallback.
- Conclusion: the gate remained safe through abstention, but multi-step targets did not produce useful memory-driven planning. Preserve as a negative result.

## Sprint 1.1.4 — Action-value estimator comparison (measured; acceptance failed)

- Fixed training-seed retention and added per-action state-coverage diagnostics. Added a quadratic ridge value estimator and compared it with the local-kernel estimator on a dedicated model-selection split. Uncertainty calibration and untouched paired tests use separate seed partitions.
- Exact-head implementation: `8b6779adb00c1764b3c983623c78f6b4afdabb5e`. BRAIN-OS CI #49100326381 and E2E Research Validation #49100326375 passed; full runner evidence was retained.
- Training: 1,920 multi-step returns across 24 seeds; each discrete action had 342–407 samples and appeared in all 24 seeds. Broad action coverage is therefore not the main source of abstention on the base distribution.
- Model-selection MAE: local kernel 0.128854 (selected); quadratic ridge 0.130778. The 0.001924 difference is small.
- Independent calibration: 960/960 supported; 89.90% empirical coverage for a 90% target required a 9.903 uncertainty multiplier. Nominal standard errors remain severely under-scaled relative to held-out return errors.
- Untouched same-dynamics test (30 paired episodes): gated memory 1.935793, model-only 1.935793, ungated memory 1.903895, random 1.491631. The gate rejected all 144 proposals; ungated memory applied 214 action changes and lost to model-only on all 30 episodes (paired delta -0.031898; 95% interval [-0.036274, -0.027521]).
- Changed dynamics (16 episodes): gated/model-only 1.249751, ungated memory 1.162635, random 1.181634; 33 gated proposals, zero accepted.
- Alternate sensors (16 episodes): gated/model-only 1.318572, ungated memory 1.229333, random 0.728344; 66 gated proposals, zero accepted. Ungated memory was worse than model-only (paired delta -0.089238; 95% interval [-0.129076, -0.049400]).
- Acceptance gate failed: no meaningful gain over model-only and no accepted memory action. Transfer non-regression is achieved only by model-only fallback, not by memory transfer. Model-only remains authoritative.
- Full protocol, per-action coverage, calibration and paired outcomes: [Sprint 1.1.4 results](SPRINT-1.1.4-RESULTS.md).

Next: diagnose multi-step target noise and the under-scaled uncertainty model. Do not tune a confidence threshold to force action acceptance. Keep PR #135 draft/unmerged until a fresh untouched paired experiment demonstrates actual planning benefit and the user explicitly approves merge.


## Sprint 1.1.5 — Value representation and uncertainty decomposition (planned)

- Sprint 1.1.4 is retained as a valid diagnosis, not a planner improvement: broad action coverage was present, the selected kernel only narrowly beat quadratic ridge, nominal uncertainty needed a 9.903 multiplier, and ungated memory degraded same-dynamics outcomes.
- The next sprint does not add planner gates or tune thresholds. It tests target/continuation variance, goal-relative and action-conditioned value features, and a seed-bootstrap ensemble that separates epistemic from irreducible uncertainty.
- Candidate representations are selected only on a dedicated seed split; uncertainty is calibrated on a separate split; model and calibration are frozen before untouched paired evaluation.
- Model-only remains the authoritative policy. The existing gate runs in shadow mode and cannot alter actions during value-model evaluation.
- Full protocol and seed partitions: [Sprint 1.1.5 plan](SPRINT-1.1.5-PLAN.md).
- Status: protocol committed; implementation, exact-head CI/E2E and fresh evidence remain pending.


## Sprint 1.1.5-A — repeated-rollout target-variance diagnostic

- Added a reproducible repeated-rollout diagnostic to measure variation in the existing six-step discounted return target.
- For each initial-state seed/action pair, every repeat reconstructs the same environment start and applies the same first action. Independent continuation seeds control only the later exploratory actions.
- Retains raw per-repeat returns and per-pair summaries in the Sprint 1 runner's JSON output.
- Reports within-pair continuation variance separately from between-pair variation in pair means; population variance is used and documented.
- Adds automated tests for determinism, seed uniqueness, fixed-pair protocol, finite variance and invalid inputs.
- This is diagnostic instrumentation only. It does not modify the value estimator, planner, gate, memory retrieval or action policy.
- Status: exact-head CI and E2E passed on commit `4dc306d27e511593fc8d3992eeea9f4d709b53d1`; retained JSON was downloaded and independently checked (24 pairs × 20 repeats = 480 returns, all five first actions represented, all per-pair variances finite/nonzero, and aggregate variance recomputed from raw returns). Between-pair variance was approximately 11.48× mean within-pair continuation variance. This is a finite-horizon synthetic diagnostic, not a causal decomposition or planner result.


## Sprint 1.1.5-B — state/action representation diagnostic (implementation; validation pending)

- Added `src/state-action-representation-diagnostic.mjs` and wired the complete diagnostic object into `src/run.mjs`.
- Compares three predeclared candidates using identical training examples: current latent quadratic features fitted per discrete action; goal-relative displacement/curvature/radial features fitted per action; and a pooled action-conditioned representation with explicit state/action interactions.
- Fits feature standardisation on training seeds only and ridge-regularises non-intercept coefficients. Candidate selection uses only the model-selection partition; the selected model is refit on training data before untouched evaluation.
- Reports per-action MAE/RMSE, overall MAE/RMSE, parameter counts, sample counts, selected candidate and predeclared feature-group ablation. Ablation is interpreted as predictive association, not causal explanation.
- Uses disjoint new seed ranges: training 16000–16031, model selection 16100–16115, untouched evaluation 16200–16223. The 1.1.5-A seeds 14000–14023 are not reused.
- Only public observations and the existing learned latent encoder are used. Hidden simulator state is not exposed. The existing estimator, planner, memory gate and action selection remain unchanged.
- Automated tests cover disjoint-seed enforcement, all three candidate representations, finite untouched metrics and the no-planner/no-estimator-change contract.
- Status: implementation and tests committed to the Sprint 1 feature branch. Exact-head CI/E2E and retained runner artifact inspection are pending.


### Sprint 1.1.5-B — verified results (PR head `ba17c77384e6889c213cd80852ee12d8ef9637b6`)

- BRAIN-OS CI #49108295444: completed successfully; Sprint 1 integration tests, end-to-end restart experiment and retained machine-readable evidence all passed.
- E2E Research Validation #49108295443: completed successfully; all eight E2E test jobs passed.
- Inspected retained artifact `brain-os-sprint1-evidence`, ID `16674105994`. The `stateActionRepresentation` output is present. Seed partitions are disjoint: train 16000–16031 (2,560 targets), selection 16100–16115 (1,280), untouched 16200–16223 (1,920).
- Untouched MAE/RMSE: latent quadratic 0.119658/0.150517; goal-relative 0.105997/0.133482; action-conditioned 0.106551/0.134462.
- Goal-relative improves descriptive untouched MAE by ~11.4% and RMSE by ~11.3% over the existing latent baseline. Action-conditioned improves over baseline but is slightly worse than goal-relative on untouched seeds, despite narrowly winning selection MAE. This is a useful generalisation warning, not a basis for selecting from the untouched data.
- Selected action-conditioned coefficient-zeroing ablation: removing goal-distance/radial features increased MAE by 0.082813; removing state/action interactions increased it by 0.014156; removing action main-effect increased it by 0.000024. Treat as predictive association only.
- The artifact does not contain per-seed paired confidence intervals, so comparisons are descriptive and not statistically conclusive.
- No estimator/planner/gate/action-selection changes. No real-world transfer or AGI claim.

Next: add per-seed paired metrics and uncertainty to a fresh preregistered evaluation of the compact goal-relative candidate. Keep the existing estimator authoritative until that validation is complete.


## Sprint 1.1.5-C — frozen goal-relative representation validation (implementation under validation)

- Added `src/goal-relative-validation.mjs` and wired its complete output into the Sprint 1 runner.
- Frozen candidate: 10 goal-relative features, per-action ridge regression, ridge 0.1. Baseline: existing six-feature latent quadratic per-action ridge. Both are fit from the same training targets; feature scaling uses training rows only.
- Preregistered partitions: train 18000–18031; same-dynamics 18100–18123; changed dynamics 18200–18223; alternate observations 18300–18323. No overlap with earlier Sprint 1.1.5-A/B seed ranges.
- Each condition reports per-seed MAE/RMSE and paired candidate-minus-baseline deltas, 10,000 deterministic seed-level bootstrap 95% intervals, standard errors and win/tie/loss counts.
- Acceptance requires both same-dynamics metric intervals to favour the candidate, at least 60% MAE seed wins, and no more than +0.01 upper-bound degradation on either metric in either transfer stress test.
- The module is evaluation-only: no estimator, planner, gate, memory, or action-selection changes. The existing estimator remains authoritative.
- Status: implementation and runner wiring committed; automated tests, exact-head CI/E2E, full runner artifact inspection and result interpretation are pending.


## Sprint 1.1.5-C — exact-head results and review (2026-12-13)

- Validated code head: `6fe9cc99da156d37869b0302fa60be734da19c22`.
- CI #49109449831 succeeded: Sprint 1 integration tests, restart experiment and evidence-retention steps passed. E2E Research Validation #49109449856 succeeded, all eight jobs passed.
- Artifact `brain-os-sprint1-evidence` ID `16674233212` contains `goalRelativeValidation`; inspected the full JSON.
- 32 training seeds / 2,560 targets; each of three test conditions has 24 seeds / 1,920 targets. Partitions are disjoint.
- Same dynamics: goal-relative MAE/RMSE 0.118436/0.147399 vs baseline 0.144114/0.194676; paired deltas -0.025678 [-0.031430, -0.020426] and -0.047277 [-0.063030, -0.033550]. 24/24 MAE seed wins.
- Changed dynamics: 0.134893/0.169633 vs 0.160163/0.198442; deltas -0.025270 [-0.028787, -0.021876] and -0.028809 [-0.033587, -0.024015]. 24/24 MAE seed wins.
- Alternate observations: 0.258115/0.372763 vs 0.356580/0.554118; deltas -0.098465 [-0.120420, -0.078681] and -0.181355 [-0.222813, -0.140191]. 24/24 MAE seed wins.
- All predeclared numeric gates pass. However, audit found alternate-observation evaluation uses a base-sensor encoded goal vector for candidate features while its evaluation target is computed using the alternate-sensor encoded goal. Treat this as a fixed-model sensor-shift stress result, not a clean goal-relative transfer validation.
- Decision: no estimator promotion. Preserve the existing estimator. Follow up with condition-correct goal encoding for alternate observations and an independent fresh replication using new seeds before a separate promotion review.


## Sprint 1.1.5-C.1 — goal-reference audit correction and independent replication

- Updated the frozen candidate's prediction interface to accept an evaluation-condition goal reference without changing fitted coefficients.
- Every condition now explicitly computes the encoded goal using its own sensor mapping; alternate-observation features and return targets therefore use the same condition-specific reference.
- Added a non-origin goal regression test so the base/alternate mapping distinction is observable.
- Preregistered fresh independent seed partitions: train 18400–18431; same 18500–18523; changed dynamics 18600–18623; alternate observations 18700–18723. Horizon 6, gamma 0.85, 80 steps/seed; paired per-seed metrics and 10,000 bootstrap resamples.
- This is evaluation-only. Frozen candidate/ridge and production estimator, planner and action selection remain unchanged. Exact-head validation and retained artifact inspection pending.


### Sprint 1.1.5-C.1 CI follow-up
The first exact-head CI run (#49111478938) failed because the existing runner subprocess test retained a 120-second timeout while the runner now executes both C and the fresh C.1 replication. The new goal-reference unit test passed; 23/24 total tests passed. Increased the subprocess timeout to 300 seconds and extended its assertions to require all four C.1 fresh seed partitions in the emitted JSON. The E2E research workflow passed, but its artifact was not used as the Sprint 1 replication evidence. The corrected exact-head Sprint 1 run subsequently passed: CI #49111925865 and E2E #49111925851. Artifact `brain-os-sprint1-evidence` ID `16675366689` contains both C and C.1 results; the fresh C.1 seed partitions and paired bootstrap metrics were independently inspected. The 300-second timeout correction resolved the integration-test timeout.


## Sprint 1.1.5-C.1 — exact-head evidence verified

- Exact code head: `b0679aeebb66d144ba76b19162477d9f261ff1b7`.
- BRAIN-OS CI #49111925865 and E2E Research Validation #49111925851 succeeded. Sprint 1 tests, full runner/restart experiment, evidence retention and all eight E2E suites passed.
- Inspected artifact `brain-os-sprint1-evidence` ID `16675366689`, SHA-256 `750577451c0f3aa2483ff979dc59846eaf5c9c463aaaf1785e2ca36d795fcd5b`.
- Fresh C.1 partitions: train 18400–18431; same 18500–18523; changed 18600–18623; alternate 18700–18723. Each evaluation condition has 1,920 targets. Seed partitions are disjoint.
- Candidate-minus-latent-quadratic paired deltas / seed-bootstrap 95% CIs:
  - Same: MAE -0.019424 [-0.023066, -0.015849]; RMSE -0.025181 [-0.029701, -0.020546].
  - Changed dynamics: MAE -0.032166 [-0.037543, -0.026756]; RMSE -0.043953 [-0.053007, -0.035968].
  - Alternate observations: MAE -0.050036 [-0.060958, -0.039357]; RMSE -0.093400 [-0.119294, -0.069800].
- Condition-specific goal encoding is corrected and the non-origin-goal regression test passed. These are prediction results only; no policy integration occurred.

## Sprint 1.1.5-D — estimator promotion review

- Added `SPRINT-1.1.5-D-ESTIMATOR-PROMOTION-REVIEW.md`.
- Decision: **CONDITIONAL — NO PROMOTION**. Goal-relative ridge beats the latent-quadratic ridge comparator in independent prediction tests, but the selected production action-value estimator is local-kernel (selection MAE 0.128854 vs quadratic ridge 0.130778). A direct comparison against local-kernel has not been run.
- Candidate uncertainty calibration, support/abstention behavior, and equal-budget candidate-vs-production policy outcomes are not implemented or validated.
- The current calibrated production gate accepted 0/144 proposals in the 30-episode same-dynamics test; gated policy matched model-only and ungated memory regressed. Candidate policy outcomes remain unknown.
- No production estimator, planner, memory gate, or action-selection changes. PR #135 remains draft/unmerged.
- Next: Sprint 1.1.5-E — direct frozen candidate-vs-local-kernel evaluation, independent uncertainty/support calibration, then fresh paired policy testing. No promotion until all preregistered gates pass.


## Sprint 1.1.5-E — active

- Added `SPRINT-1.1.5-E-PLAN.md` with a staged E1/E2/E3 protocol and preregistered disjoint seed partitions.
- E1 is the first deliverable: fair direct comparison against selected local-kernel production estimator, separate uncertainty calibration, candidate support/abstention diagnostics, and reproducible held-out paired metrics.
- E2 is shadow decision evaluation; E3 is fresh equal-budget paired policy evaluation only if E1/E2 gates pass.
- Candidate remains frozen (10 goal-relative features, ridge 0.1). No production code or action-selection changes. No promotion.


## Sprint 1.1.5-E — E1 implementation in progress

- Added `src/goal-relative-production-comparison.mjs` and automated tests.
- Direct comparator is the selected local-kernel `MultiStepActionValueModel`; candidate remains frozen at 10 goal-relative features and ridge 0.1.
- Both estimators use identical training rows and six-step return targets. Each has a separate uncertainty calibration partition.
- Candidate support is action-conditioned. Unsupported candidate estimates fall back to the unchanged production local-kernel estimate when available; unsupported-by-both samples are counted as uncovered.
- Paired prediction errors are compared on the common production-supported query set; candidate-supported-only error/support is reported separately to avoid mismatched denominators.
- Unit tests and exact-head workflows pending. No full-seed E1 artifact or promotion result exists yet. Production estimator, planner and action selection unchanged.


## Sprint 1.1.5-E — E1 results and decision

- Full E1 run and artifact inspected: CI #49113446641 E1 job passed; artifact ID 16675971735 from source head `d4bd8e5b069751ba1e306d43ae763164fd7d2826`.
- The first CI attempt at the later test head exposed a test-file syntax error (literal escaped newline); corrected in commit `c92284ae0f9b7572dddeb743cefe1c700cf9c71e`. Exact-head CI/E2E rerun is pending.
- E1 direct comparator results: same-dynamics MAE improved but RMSE inconclusive; changed-dynamics both metrics improved; alternate-observation both metrics materially worse.
- Candidate and production support rates matched exactly, so the candidate did not extend support. Candidate aggregate calibration was 90.05% on the calibration partition, but held-out coverage degraded under transfer (78.56% changed dynamics; 63.78% alternate observations).
- E1 gate failed. No production changes. E2/E3 blocked.
- Next: E1.1 diagnose sensor-shift representation and uncertainty-transfer failure on fresh seeds. Frozen E1 candidate remains unchanged.



## Sprint 1.1.5-E1.1 — sensor-shift normalization (implementation pending validation)

- Identified a plausible representation-shift mechanism: the goal was re-encoded for alternate sensors, but the alternate observations still pass through a PCA basis learned on base-sensor observations. The candidate's goal-relative features are therefore not guaranteed to be invariant to the sensor mapping.
- Added an isolated affine calibration experiment mapping alternate latent observations into the base latent coordinate system. The mapping is fitted only from paired base/alternate observation streams under identical seeded actions; the learner does not access hidden simulator state.
- The frozen 10-feature candidate (ridge 0.1) and production local-kernel estimator are trained on the same base-sensor rows. Both receive independent uncertainty calibration on paired alternate-sensor seeds.
- New partitions: training 19500–19531; alignment 19600–19615; calibration 19700–19723; validation 19800–19815; untouched test 19900–19923.
- Added an exact-head CI evidence job, deterministic tests, and retained JSON artifact. CI/E2E and artifact inspection are pending.
- No production estimator, planner, memory gate, or action-selection change. E2/E3 remain blocked.
