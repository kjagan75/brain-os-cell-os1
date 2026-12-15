# M15.3.6C — independent transition-confidence calibration results

## Decision

**Calibration acceptance: FAIL (Bayesian estimator did not outperform the raw-frequency baseline).**

This is a valid negative result. Do not integrate the Bayesian estimator into planner decisions on the basis of this experiment.

## Reproducible run

- Final workflow run: [49524362007](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49524070812)
- Head commit: `d12549b700c888c32e92b91135841560f4f6a6c6`
- Artifact: `m15-3-6c-independent-calibration-report` (artifact ID `16869783477`)
- Environment: repository `KeyLockEnvironment`
- Mechanisms: standard and conveyor
- Estimator: M15.3.6A Dirichlet transition estimator, symmetric Jeffreys prior `alpha=0.5`
- Training: 12 fixed seeds (10501–10512) per mechanism; 24 episodes and 4,197 transitions total; 30 transition contexts learned.
- Calibration: 100 disjoint seeds (18501–18600) per mechanism; 200 episodes and 34,120 one-step prediction cases.
- Estimator frozen before calibration; no calibration observation updated it.
- Final test seeds 19501–19600 were not read or executed.

Random-action trajectories were used to sample transition contexts. This evaluates one-step transition prediction, not task-solving performance.

## Held-out results

| Metric | Overall | Standard | Conveyor |
|---|---:|---:|---:|
| Prediction cases | 34,120 | 17,402 | 16,718 |
| Accepted predictions | 32,905 | 17,011 | 15,894 |
| Accepted coverage | 96.44% | 97.75% | 95.07% |
| Accepted accuracy | 100% | 100% | 100% |
| Accepted seeds with zero false accepts | 100/100 | 100/100 | 100/100 |
| One-sided 95% Wilson lower bound across clean seeds | 97.37% | 97.37% | 97.37% |
| One-sided 95% Wilson upper bound across seeds with any false accept | 2.63% | 2.63% | 2.63% |
| Bayesian Brier | 0.0008026 | 0.0000830 | 0.0015517 |
| Frequency Brier | 0.0003664 | approximately 0 | 0.0007477 |
| Bayesian log loss | 0.004928 | 0.002462 | 0.007495 |
| Frequency log loss | 0.000508 | approximately 0 | 0.001037 |
| Bayesian ECE | 0.004627 | 0.002439 | 0.006904 |

The accuracy and false-acceptance bounds above use **independent seed clusters**, not individual transitions. A seed is counted as clean only when every accepted prediction within that seed is correct. All 100 calibration seeds per mechanism were accepted and clean.

## Statistical correction made during this milestone

The first analysis used pooled Wilson intervals over tens of thousands of transitions. Those transitions are correlated within each episode/seed, so treating every transition as an independent Bernoulli trial overstates the effective sample size.

The evaluator was corrected before finalizing this report:
- Wilson bounds used for the acceptance gate now operate over independent seed clusters.
- A seed is a clean cluster only if all its accepted predictions are correct.
- Pooled transition-level Wilson bounds remain in the report as descriptive diagnostics only; they do not determine pass/fail.
- A regression test verifies that the cluster-level bound, rather than the much narrower pooled bound, controls acceptance.

This correction is included in the M15.3.6C branch and was revalidated in CI.

## Why the Bayesian estimator did not pass

The paired seed-clustered Brier difference is defined as Bayesian minus frequency; negative values favour Bayesian.

- Overall mean difference: **+0.0004501**
- Approximate 95% interval: **[+0.0003967, +0.0005034]**
- Standard: **+0.0001183**, interval **[+0.0000592, +0.0001773]**
- Conveyor: **+0.0008890**, interval **[+0.0007604, +0.0010177]**

The interval is positive for both mechanisms. The frequency baseline therefore has lower Brier score in this simulator experiment. It also has lower log loss and ECE.

A plausible explanation is that sampled simulator contexts are highly repeatable/deterministic: the frequency baseline approaches probability 1 for observed outcomes, while the Bayesian prior retains non-zero mass for alternatives and `OTHER`. This is not proof that Bayesian estimates are unsuitable for stochastic or partially observed environments.

## Interpretation and limitations

1. The Bayesian acceptance gate accepted 96.44% of held-out cases and no accepted errors were observed across 100 independent seeds per mechanism.
2. That does **not** make Bayesian the better probability estimator: its Brier and log-loss scores were worse than the frequency baseline.
3. The frequency baseline's near-perfect results are specific to this simulator and context representation.
4. Random-action trajectories may not represent the planner's future action/context distribution.
5. The Wilson bounds are seed-level clean-cluster bounds, not per-transition confidence guarantees.
6. This is simulator-only, one-step prediction evidence. It does not establish physical-world transfer or AGI.

## Required next investigation

Before touching final-test seeds, investigate whether the result is caused by:
- deterministic simulator dynamics and the adequacy of context key `(targetTile, hasKey, action)`;
- the `OTHER` residual category and fixed Jeffreys prior strength;
- the distinction between uncertainty estimation and proper-scoring-rule performance;
- calibration under planner-selected rather than uniformly random actions;
- missing context variables, especially the cell beyond a conveyor.

Do not tune on final-test seeds. Keep the estimator disconnected from the production planner. Final test remains reserved until the evaluation design and candidate are frozen.
