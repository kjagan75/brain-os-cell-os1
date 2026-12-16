# E0 daily engineering report — 2026-12-16

## Scope
Independent-from-scratch Python prototype in `e0-evolutionary-intelligence/`, isolated on branch `e0-evolutionary-intelligence`. Existing BRAIN-OS/NLCI implementation code is not imported or modified.

## Completed before this run
- Added durable SQLite storage for learned facts, internal agent state and prediction trials.
- Added autonomous gap discovery from a finite environment concept inventory; callers no longer need to provide the goal list.
- Added bounded multi-step learning cycles and restart/recovery.
- Replaced hard-coded knowledge-coverage increments with a denominator derived from the environment inventory.
- Added a standalone metacognitive monitor with Brier score, aggregate calibration gap, Beta(1,1) posterior mean and Wilson 95% interval.
- Connected pre-action success forecasts to autonomous fact-learning actions. The forecast uses only prior outcomes in the same task context; the current outcome is stored for the next forecast.
- Removed the hand-coded fixed competence increment. Task-conditioned competence evidence is reported separately from generic internal state.
- Added tests for forecast adaptation after success/failure, restart persistence and isolation between task contexts.

## Today's increment — multi-task-family estimator comparison
- Added a chronological rolling-origin evaluator that compares a task-conditioned Beta(1,1) estimator against a pooled Beta(1,1) baseline.
- Both estimators predict each held-out outcome before it is added to history; the initial warm-up trials are excluded from scoring.
- Reports overall and per-context Brier scores, held-out sample counts, and the task-conditioned score improvement relative to pooled estimation.
- Added deterministic synthetic tests with two contrasting task families (one consistently successful, one consistently unsuccessful) plus warm-up/empty-holdout and invalid-parameter checks.
- This is offline evaluation only. The autonomous fact-learning loop remains one synthetic task family; no strategy is changed based on these results.

## Today's on-demand build — separated multi-family benchmark

- Added `ControlledTaskEnvironment` with three deterministic synthetic families (symbol recall, relational inference and compositional planning), each with an explicit difficulty score and distinct training/held-out outcome sequences.
- Added a strict held-out evaluator. It computes task-conditioned and pooled Beta(1,1) forecasts from training outcomes only, freezes those forecasts, and only then scores the held-out outcomes. Held-out labels cannot leak into forecasts.
- Added per-family training counts, difficulty, fixed forecasts and Brier scores, plus aggregate held-out Brier comparison.
- Integrated the benchmark into the normal CLI JSON output so a user run exposes the evidence.
- Added regression tests for family/data validation, held-out leakage resistance, comparison against the pooled baseline, and CLI integration.
- This remains a deterministic offline benchmark; the autonomous agent has not yet been shown to perform live reasoning across these three task families.

## Validation evidence

### Previous integrated forecasting increment
- E0 validation run #41 completed successfully on Python 3.12.
- **18 tests passed**; deterministic demonstration and evidence-artifact upload also succeeded.
- Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49866946815

### Current increment
- Implementation and regression tests committed to the feature branch.
- E0 validation run #50 completed successfully on Python 3.12: **20 tests passed**; deterministic demonstration and evidence-artifact steps succeeded.
- Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49875129477
- The two new tests validate that task-conditioned estimates outperform a pooled baseline on contrasting synthetic task families and that warm-up/empty-holdout behaviour is explicit.

### Current on-demand increment
- Code and tests are committed to the E0 feature branch.
- E0 validation run #64 completed successfully on the latest feature-branch head: **24 tests passed**; deterministic demonstration, evidence summary and artifact upload all succeeded.
- Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49881945104
- Earlier code-specific run #60 also passed the same 24-test suite. The latest run additionally validates the final documentation commit.

## What is measured
- Pre-action forecast probability for the synthetic fact-lookup task family.
- Observed success/failure after the environment query.
- Brier score, aggregate calibration gap, Beta posterior mean and Wilson interval.
- A rolling-origin held-out comparison between task-conditioned and pooled Beta estimators across distinct recorded task contexts.
- A separate fixed-forecast comparison on 24 training and 12 held-out synthetic trials across three task families; both forecasts are frozen using training data only.
- Persistence of forecasts and outcomes across restarts.

The comparison uses small synthetic deterministic histories. It is not evidence of robust calibration on real-world tasks, and the small sample size does not justify strategy promotion.

## Demonstrated vs not demonstrated
Implemented; prior features validated:
- Autonomous gap discovery in a finite synthetic environment.
- SQLite persistence of facts, experiences, state and prediction evidence.
- Pre-action forecasting updated from prior outcomes in one task family.
- Separate task-conditioned calibration/competence reporting.

Implemented and validated in the previous increment:
- Chronological held-out comparison of task-conditioned and pooled estimators across multiple recorded task contexts.

Implemented and validated in this increment:
- Controlled three-family benchmark with explicit difficulty and strict separated held-out evaluation.
- CLI exposure of multi-family benchmark metrics.

Not yet demonstrated:
- A live agent operating across multiple task families.
- Generalisation of competence estimates to genuinely unseen task families.
- Prediction of learning progress or information gain.
- Adaptive strategy selection based on measured competence.
- Causal/world-model reasoning, open-ended exploration, transfer to unfamiliar environments, or AGI.

## Next engineering objective
After validating this benchmark, expand the trial generator to multiple independent deterministic seeds and difficulty regimes, then compare task-conditioned, pooled and hierarchical/shrunk estimators on held-out families. Do not let estimates influence strategy selection until held-out evidence is adequate across every task family.

Research rationale: `docs/RESEARCH_BASIS.md`.

## Daily user test
In Codespaces:
```bash
cd e0-evolutionary-intelligence
python -m pip install -e ".[dev]"
pytest
python -m e0_foundation --db /tmp/e0-test.sqlite3 --steps 10
python -m e0_foundation --db /tmp/e0-test.sqlite3 --steps 10
```

The suite now includes a synthetic multi-context comparison. The same SQLite DB is reused for the demo so the second run should not relearn the three stored concepts.

## Governance
PR #265 remains draft and unmerged. No changes to `main`, no automatic merge, no external spending or credentials, no arbitrary command execution, and no self-modifying deployment.


## Immediate on-demand build — repeated-seed estimator study (2026-12-16)

- Added reproducible task-family generation from independent seeds, with separate training and held-out samples in two stipulated synthetic regimes: nominal and shifted.
- Added a third candidate forecast: fixed-strength partial pooling toward the pooled training rate. This is a transparent shrinkage baseline, not a fitted hierarchical model.
- The estimator suite freezes task-conditioned, pooled and shrunk forecasts from training data only, then scores untouched held-out labels.
- Integrated a 12-seed × 2-regime benchmark into the CLI: 24 seeded environments, each with 96 training and 96 held-out outcomes.
- Each regime reports mean Brier scores and per-seed results for all three estimators. No estimator is promoted.
- Added tests for deterministic seeds, regime separation, estimator output, holdout leakage resistance, invalid shrinkage and repeated-seed reporting.
- These generated outcomes use stipulated synthetic probabilities; they are simulation evidence, not empirical real-world performance.
- Next: inspect per-seed/regime variation and confidence intervals, then consider a preregistered strategy-selection experiment only if evidence supports it. Do not select from aggregate synthetic means alone.


### Validation of the repeated-seed/shrinkage increment

- GitHub Actions run #67 completed successfully on commit `d6ab40715f835a37dcb061b4c8161662c2f12942`.
- **27 tests passed** on Python 3.12; the deterministic CLI demonstration, evidence-summary generation and artifact upload all succeeded.
- Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49897357564
- Evidence artifact: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49897357564/artifacts/17045701269
- Across 12 seeds per regime (1,152 held-out outcomes per regime), mean Brier scores were:
  - Nominal: task-conditioned 0.21188; shrunk 0.21275; pooled 0.24137.
  - Shifted: task-conditioned 0.22901; shrunk 0.22962; pooled 0.25522.
- These close task-conditioned/shrunk results and poorer pooled results are descriptive synthetic benchmark findings only. They do not establish external validity or justify estimator/strategy promotion. No model selection or strategy change was made.



## On-demand continuation — paired-seed uncertainty analysis

- Added a deterministic paired-seed percentile bootstrap (10,000 resamples) for three predeclared estimator contrasts in each synthetic regime: task-conditioned minus pooled, shrunk minus pooled, and task-conditioned minus shrunk Brier score.
- Resampling is paired at the seed level: each bootstrap draw samples a seed's complete set of estimator results together, preserving within-seed pairing rather than treating the three estimators as independent.
- Reports the mean paired difference and 95% percentile interval. Negative differences favour the first estimator named in the contrast because lower Brier score is better.
- Added deterministic and validation tests for the bootstrap routine and benchmark integration.
- The interval describes variation across this synthetic seed generator only. It does not account for uncertainty about the stipulated data-generating probabilities, model misspecification, or real-world task distributions. With only 12 seeds, intervals are exploratory; they are not a promotion gate.
- No estimator or strategy is selected or promoted. The next step is to inspect the actual intervals and decide whether a separately preregistered strategy experiment is justified.



### Paired-seed uncertainty results and validation

- E0 validation run #76 completed successfully on commit `1bacff3598664374f57c54968773e9cc3631b3a9`: **29 tests passed** on Python 3.12; the deterministic CLI demo and evidence artifact upload also succeeded.
- Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49900310551
- Evidence artifact: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49900310551/artifacts/17047181305
- Paired differences are defined as first estimator's Brier score minus second estimator's score; negative favours the first estimator.
- Nominal regime (12 paired seeds): task-conditioned minus pooled mean -0.02949, 95% bootstrap interval [-0.03939, -0.01905]; shrunk minus pooled -0.02861, interval [-0.03804, -0.01901]; task-conditioned minus shrunk -0.000876, interval [-0.001815, -0.000042].
- Shifted regime (12 paired seeds): task-conditioned minus pooled mean -0.02621, interval [-0.03911, -0.01125]; shrunk minus pooled -0.02560, interval [-0.03739, -0.01169]; task-conditioned minus shrunk -0.000609, interval [-0.001638, 0.000462].
- Interpretation: both family-aware estimators outperform the pooled estimator within this particular synthetic generator; task-conditioned and shrinkage are practically close, with the shifted-regime interval for their difference crossing zero. The nominal interval is very narrow and based on only 12 seeds; do not treat it as robust evidence of general superiority.
- No estimator is promoted. The evidence supports moving to a preregistered experiment that tests whether task selection / learning-progress predictions improve held-out outcomes, while retaining fixed baselines and strict safety gates. It does not justify turning the estimator directly into a live policy.


## On-demand increment — controlled task selection and learning progress

- Added `planning.py` with three fixed controls: uniform random, round-robin, and a learning-progress heuristic (difference between recent and preceding outcome windows plus a bounded exploration bonus).
- The simulator provides three stipulated practice-dependent learning curves. Each policy gets the same 60-step training budget; the policy is frozen before separate held-out trials are generated for each task family.
- Added paired-seed bootstrap comparisons against both controls, per-task practice counts, held-out outcomes, deterministic seeds, and input validation.
- Integrated the benchmark into the CLI and added unit/integration tests. This remains an offline simulator; it does not train the live agent or demonstrate transfer.
- No policy is promoted. The next step is inspect actual benchmark intervals, then test robustness across different learning-curve shapes and regimes before considering any live integration.



### Task-selection experiment — validation and first results

- Final E0 validation for branch head `b2170ec4a44157f922c87be41ffdff2b3cc6cca5` succeeded: **40 tests passed**; CLI deterministic demonstration and evidence artifact upload passed.
- Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49912166378
- Across 24 paired synthetic seeds, mean held-out success rates were:
  - Learning-progress heuristic: 0.71094
  - Uniform random: 0.70486
  - Round-robin: 0.71267
- Paired differences (learning-progress minus baseline): vs random +0.00608, 95% bootstrap interval [-0.01737, +0.03125]; vs round-robin -0.00174, interval [-0.02821, +0.02561].
- Both intervals cross zero. The current adaptive heuristic has no demonstrated advantage over either control in this simulator. The small mean advantage over random is inconclusive; round-robin is marginally higher on the point estimate.
- Decision: **do not promote the adaptive policy** and do not connect it to the live agent. Next, vary learning-curve shapes, noise, and regime shifts under a predeclared robustness matrix; retain random and round-robin controls. If the heuristic remains non-competitive, revise or reject it rather than tuning to this test set.


## On-demand continuation — task-selection robustness matrix (2026-12-16)

- Added explicit training-feedback noise and held-out distribution-shift controls to the task-selection simulator. Noise flips a bounded fraction of training observations; the policy sees only the noisy feedback. A held-out shift changes success probabilities only after the policy has been frozen.
- Added six predeclared scenarios: balanced clean curves, early saturation, late bloomers, noisy feedback, downward held-out shift, and upward held-out shift.
- Compared learning-progress selection with random and round-robin controls using equal budgets and paired deterministic seeds. Each contrast reports a paired-seed bootstrap 95% interval.
- Added input validation and regression tests for deterministic noise/shift evaluation, scenario coverage, intervals and CLI integration.
- This remains a synthetic robustness study. It does not show generalisation to unseen task semantics, and no policy is promoted.
- Next: run the full GitHub validation, inspect scenario-level results, and decide whether the learning-progress heuristic should be revised or rejected. If it is not consistently competitive, retain simple controls and move to an alternative progress estimator rather than tuning to this matrix.


### Robustness results — run #100 (validated)

- E0 validation run #100 completed successfully on Python 3.12: **48 tests passed**, CLI deterministic demonstration passed, evidence artifact upload passed.
- Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49914648268
- 32 paired seeds per policy in each of six synthetic scenarios.
- Learning-progress minus random / round-robin mean held-out success-rate differences:
  - Balanced clean: -0.01693 [−0.03874, +0.00391] / +0.00553 [−0.01921, +0.03060].
  - Early saturation: -0.02604 [−0.04069, −0.01107] / -0.03060 [−0.04980, −0.01107].
  - Late bloomer: -0.01497 [−0.03353, +0.00163] / +0.00260 [−0.02083, +0.02539].
  - Noisy feedback: -0.00944 [−0.02441, +0.00521] / -0.01693 [−0.03320, −0.00033].
  - Downward shift: -0.01660 [−0.03548, +0.00130] / -0.02279 [−0.04427, −0.00065].
  - Upward shift: -0.00033 [−0.01432, +0.01335] / -0.00098 [−0.02246, +0.02018].
- Decision: the short-window heuristic is not robustly competitive. It is significantly worse than round-robin in early saturation, noisy feedback and downward shift; no scenario establishes a reliable advantage. Keep it out of the live agent.
- Next: compare a Beta(1,1)-smoothed progress estimate with an uncertainty bonus against the same controls and stress matrix. This is a new candidate, not an assumed improvement.


### Bayesian-smoothed progress candidate — run #109 (validated)

- E0 validation run #109 succeeded: **48 tests passed**, CLI deterministic demonstration passed, evidence artifact upload passed.
- Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49914897784
- Added a Beta(1,1)-smoothed difference between recent and preceding outcome windows, with an uncertainty bonus, and compared it against the same six stress scenarios and controls.
- Across all six scenarios the candidate did not establish a reliable advantage. It was significantly below random in the late-bloomer scenario (mean difference −0.02734; 95% interval [−0.04427, −0.01042]) and below round-robin in noisy feedback (−0.01986; [−0.03646, −0.00358]). The remaining intervals also do not show a reliable benefit.
- Decision: reject both short-window progress variants as live task-selection policies for this prototype. Keep them only as recorded experimental baselines; do not promote them.
- Next: test a distinct, principled alternative—Bayesian expected information gain from a Beta-Bernoulli task model—against random and round-robin. This explores uncertainty reduction rather than assuming observed short-window progress predicts future learning.


## Next candidate — Bayesian expected information gain (in progress)

- Added a fifth policy to the offline robustness matrix: Beta-Bernoulli expected information gain.
- For each task, the score is mutual information between its unknown Bernoulli success probability and one additional binary observation, under a Beta(1,1) prior updated from observed training outcomes.
- The implementation uses a standard-library digamma approximation and the exact Beta-Bernoulli entropy identity; tests cover symmetry and decreasing information gain after concentrated evidence.
- This is conceptually distinct from the rejected short-window progress estimators: it values reduction in uncertainty, not a recent improvement in success rate.
- It remains an offline candidate. Compare with random and round-robin across all six predeclared scenarios; no promotion unless held-out evidence is robust and practically meaningful.


### Expected-information-gain results — run #117 (validated)

- E0 validation run #117 completed successfully: **49 tests passed**, CLI deterministic demonstration passed, evidence artifact upload passed.
- Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49915166120
- The information-gain selector beat round-robin in the balanced-clean scenario (mean difference +0.03125; 95% interval [+0.01204, +0.04980]) but not random (interval crossed zero).
- It did not generalise: in the late-bloomer scenario it was significantly below random (−0.02572; [−0.04069, −0.01139]); all other scenario contrasts failed to show a reliable advantage.
- Decision: do not promote pure information gain. Its value depends on whether uncertainty reduction is useful for the agent's goals, and on the cost of obtaining the information.

## Next candidate — utility- and cost-aware information gain (in progress)

- Extended task definitions with explicit positive utility weights and action costs.
- Added a candidate that ranks tasks by expected information gain × utility / action cost.
- Added a seventh scenario with distinct task values and costs; the report retains raw success, utility-weighted success, utility per training cost, and paired bootstrap contrasts.
- This tests a more relevant decision objective: not just learning what is uncertain, but whether the expected knowledge is valuable enough to justify the effort.
- Still synthetic and offline; no live policy integration or promotion.
