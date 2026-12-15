# M15.3.6C — independent transition-confidence calibration results

## Decision

**Calibration acceptance: FAIL (Bayesian estimator did not outperform the raw-frequency baseline).**

This is a valid negative result. Do not integrate the Bayesian estimator into planner decisions on the basis of this experiment.

## Reproducible run

- Workflow run: [49523297083](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49523297083)
- Head commit: `101599c0bec1cac8992e6d1ac15452cdf240bad6`
- Artifact: `m15-3-6c-independent-calibration-report` (artifact ID `16871045464`)
- Environment: repository `KeyLockEnvironment`
- Mechanisms: standard and conveyor
- Estimator: M15.3.6A Dirichlet transition estimator, symmetric Jeffreys prior `alpha=0.5`
- Training: 12 seeds (10501–10512) per mechanism; 24 episodes and 4,197 transitions total; 30 transition contexts learned.
- Calibration: 100 disjoint seeds (18501–18600) per mechanism; 200 episodes and 34,120 one-step prediction cases.
- Estimator frozen before calibration; no calibration observation updated it.
- Final test seeds 19501–19600 were not read or executed.

Random-action trajectories were used to sample transition contexts. The experiment evaluates one-step transition prediction, not task-solving performance.

## Held-out results

| Metric | Overall | Standard | Conveyor |
|---|---:|---:|---:|
| Prediction cases | 34,120 | 17,402 | 16,718 |
| Accepted predictions | 32,905 | 17,011 | 15,894 |
| Accepted coverage | 96.44% | 97.75% | 95.07% |
| Accepted accuracy | 100% | 100% | 100% |
| One-sided 95% Wilson lower bound | 99.992% | 99.984% | 99.983% |
| False acceptance | 0% | 0% | 0% |
| Bayesian Brier | 0.0008026 | 0.0000830 | 0.0015517 |
| Frequency Brier | 0.0003664 | approximately 0 | 0.0007477 |
| Bayesian log loss | 0.004928 | 0.002462 | 0.007495 |
| Frequency log loss | 0.000508 | approximately 0 | 0.001037 |
| Bayesian ECE | 0.004627 | 0.002439 | 0.006904 |

The accepted-prediction accuracy and confidence gates passed, including the minimum accepted count and 100 distinct calibration seeds per mechanism.

## Why the estimator did not pass

The paired seed-clustered Brier difference is defined as Bayesian minus frequency; negative values favour Bayesian.

- Overall mean difference: **+0.0004501**
- Approximate 95% interval: **[+0.0003967, +0.0005034]**
- Standard: **+0.0001183**, interval **[+0.0000592, +0.0001773]**
- Conveyor: **+0.0008890**, interval **[+0.0007604, +0.0010177]**

The interval is positive for both mechanisms. The frequency baseline therefore has lower Brier score in this simulator experiment. It also has lower log loss and ECE.

The likely explanation is that the sampled simulator transition contexts are highly repeatable/deterministic: the frequency baseline approaches probability 1 for observed outcomes, while the Bayesian prior retains non-zero mass for alternatives and `OTHER`. That is a plausible explanation, not proof that the Bayesian estimator is unsuitable for stochastic or partially observed environments.

## Interpretation and limitations

1. The Bayesian estimator's conservative gate accepted 96.44% of cases and had no observed accepted errors in this calibration sample.
2. That does **not** make it the better probability estimator: its Brier and log-loss scores were worse than the frequency baseline.
3. The frequency baseline's near-perfect results are specific to this simulator and this context representation.
4. Random-action trajectories are not necessarily representative of the planner's future action/context distribution.
5. The Wilson interval is a diagnostic on training support for the selected category; it is not an independent calibration guarantee.
6. This is simulator-only, one-step prediction evidence. It does not establish physical-world transfer or AGI.

## Required next investigation

Before touching final-test seeds, investigate whether the observed result is caused by:
- deterministic simulator dynamics and the adequacy of the current context key `(targetTile, hasKey, action)`;
- the `OTHER` residual category and fixed Jeffreys prior strength;
- the difference between uncertainty estimation and proper-scoring-rule performance;
- calibration under planner-selected rather than uniformly random actions;
- missing context variables, especially the cell beyond a conveyor.

Do not tune on final-test seeds. Keep the estimator disconnected from the production planner. Final test remains reserved until the evaluation design and candidate are frozen.
