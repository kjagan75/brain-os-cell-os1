# CLM v0.1.2 — Calibration Failure and Candidate B Solver Review

**Status:** Calibration attempt failed; no configuration freeze was produced.  
**Experiment source commit:** `422ae537522ece60babb3bd68cdd29e3b3a6a21f`  
**Workflow run:** [48987308130](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48987308130)  
**Issue command:** [Issue #118](https://github.com/kjagan75/brain-os-cell-os1/issues/118)  
**Scope:** Postmortem and mathematical review only. No model or frozen protocol changes are made by this report.

## 1. Executive finding

The chat-triggered execution chain worked:

1. GitHub issue comment triggered the workflow.
2. Windows runner, Node.js and Python setup succeeded.
3. The workflow checked out the approved experiment source commit.
4. Python launched the PowerShell runner.
5. PowerShell invoked the Node calibration module.

The calibration computation then stopped with:

```text
Error: elastic-net did not converge within 20000 iterations
    at fitElasticFromStats (clm-v012-selectors.mjs:268)
    at fitElasticNet (clm-v012-selectors.mjs:331)
    at fitConfiguration (clm-v012-calibration.mjs:72)
    at evaluateConfiguration (clm-v012-calibration.mjs:121)
    at runClmV012Calibration (clm-v012-calibration.mjs:145)
```

This is a Candidate B numerical convergence failure. It is not a failure of the Python/PowerShell/GitHub trigger mechanism.

**No calibration freeze record was produced. Candidate A's calibration selection is also incomplete.** The harness aborts the whole operation when any one configuration fit throws.

## 2. What was and was not executed

The frozen calibration partition is seeds 2101–2120. For each seed the harness creates 740 training rows and five calibration blocks of 60 rows. The configuration grid has six Candidate A configurations and 80 Candidate B configurations (four rho values × 20 alpha values).

The harness generates the calibration seed data before evaluating the grid. It then evaluates configurations in order. The failure occurred during the Candidate B grid evaluation, before the final selection, stability resampling and freeze-record construction completed.

Consequences:

- The process did enter the calibration routine and generated the calibration partition in memory.
- The process did not complete the calibration configuration grid.
- No valid Candidate A/B global configuration selection was produced.
- No valid freeze record was produced.
- No confirmatory interaction seeds 3001–3020 or null seeds 4001–4020 were generated or evaluated by this run.
- No confirmatory evaluator was invoked.
- The experiment source commit used by the runner remains the pinned commit above.
- The one-shot issue/workflow claim was recorded. Do not remove it or replay this calibration command against the same frozen v0.1.2 calibration partition.

The current log does **not** identify the exact failing calibration seed, rho, alpha index or alpha value. The exception contains only the global iteration limit. It would be incorrect to claim that all Candidate B configurations failed.

## 3. Candidate B mathematical implementation review

The implemented objective is:

[
min_{\beta_0,\beta}
\frac{1}{2n}\|y-\beta_0\mathbf 1-X\beta\|_2^2
+\alpha\rho\|\beta\|_1
+\frac{\alpha(1-\rho)}{2}\|\beta\|_2^2.
]

The implementation centres the response and standardised feature columns, leaves the intercept unpenalised, and uses the coordinate update:

[
\beta_j\leftarrow
\frac{S\left(
\frac{c_j-\sum_{k\ne j}G_{jk}\beta_k}{n},
\alpha\rho
\right)}
{G_{jj}/n+\alpha(1-\rho)},
]

where (S(z,\lambda)=\operatorname{sign}(z)\max(|z|-\lambda,0)).

This update is consistent with the stated objective for a non-constant standardised column. The failure alone does not demonstrate that the objective or coordinate update is mathematically wrong.

### 3.1 Likely convergence stressors

**A. The rho grid includes pure Lasso**

At (\rho=1), the L2 term is zero. The design contains correlated nonlinear features derived from related sensor channels and actions. With highly correlated columns, Lasso solutions can be non-unique or poorly conditioned. Cyclic coordinate descent can converge slowly and coefficient identity can be unstable.

**B. The alpha path is not warm-started**

The protocol evaluates 20 logarithmically spaced alpha values from (\alpha_{\max}) to (10^{-3}\alpha_{\max}). The code calls the fitter independently for each configuration, and each fit initialises all coefficients to zero. It does not reuse the converged coefficient vector from the preceding, more strongly regularised alpha value.

A warm-started path is a natural numerical improvement, particularly as the penalty weakens and more correlated features become active.

**C. The stopping rule is incomplete**

The current solver stops when the maximum absolute coefficient change in a full sweep is at most (10^{-8}), with a hard limit of 20,000 sweeps. It does not calculate a KKT optimality residual or a duality gap. A coefficient-change threshold is a useful diagnostic but does not, by itself, quantify distance from satisfying all optimality conditions.

**D. The failure is not isolated or contextualised**

The calibration loop does not catch and annotate individual fit failures. It does not include seed, rho, alpha index, alpha fraction, alphaMax, iteration count, or final convergence diagnostics in the exception. One failure therefore discards the whole in-memory calibration report and prevents an evidence-based diagnosis of the problematic region of the grid.

**E. Numerical conditioning still needs direct measurement**

Features are standardised using training-only means and scales, which is correct. But standardisation does not remove correlations between columns. The centred Gram matrix can still have a high condition number. The current solver does not report a condition estimate, KKT residual history, or objective progress for a failed fit.

These are plausible causes and diagnostic gaps, not a proven attribution to one specific seed/configuration. The current failed run does not expose enough detail to distinguish them.

## 4. Recommended mathematical and solver review for a new version

Do not change the frozen v0.1.2 source or protocol in place. If a new experiment is approved, create a separately versioned v0.1.3 mathematical review and protocol.

Recommended solver design to evaluate:

1. **Keep the same declared objective initially.** Do not change alpha scaling, rho semantics, feature grammar or loss definition while diagnosing the numerical solver.
2. **Use a regularisation path with warm starts.** For each seed and rho, fit from strongest alpha to weakest alpha, passing the preceding converged coefficients to the next fit.
3. **Add KKT-based convergence checks.** Report the maximum coordinate-wise KKT violation and, where practical, a primal-dual gap. Require both the coefficient-change condition and a predeclared optimality condition.
4. **Use an active-set strategy with full KKT rechecks.** Optimise currently active coefficients, then check every excluded feature against the KKT conditions before declaring convergence. Do not rely solely on a heuristic screening rule.
5. **Make failure diagnostics explicit.** Record seed, rho, alpha index, alpha fraction, per-seed alphaMax, iterations, objective value, coefficient-change maximum, KKT residual, active-set size and Gram conditioning diagnostics.
6. **Treat rho=1 as a special pure-Lasso boundary case.** Test it separately on correlated and duplicate-column fixtures. Compare against a trusted reference implementation. Do not silently add an L2 term or remove rho=1 from the frozen v0.1.2 grid.
7. **Add solver reference tests.** Include orthogonal predictors with a closed-form solution, correlated predictors, exact duplicate columns, near-duplicate columns, zero-variance columns, and a regularisation path. Verify objective values and KKT conditions, not only coefficient finiteness.
8. **Separate numerical failure from scientific scoring.** A failed fit must be reported as a failed configuration and must invalidate calibration under the frozen protocol; it must not be silently skipped and the remaining grid used to select a winner.

A proximal-gradient/FISTA or coordinate-descent implementation may be compared against a trusted small reference solver on development-only fixtures. Choose the algorithm based on correctness and reproducibility, not on whichever gives the best calibration MAE.

## 5. Proposed v0.1.3 acceptance requirements before any new calibration

- Every solver fixture matches the trusted objective/reference within a predeclared numerical tolerance.
- KKT residual and/or duality-gap thresholds are frozen and met on all fixtures.
- Repeated runs are deterministic within stated numerical tolerances.
- Warm-start and cold-start solutions agree in objective and KKT residual.
- Duplicate/collinear features do not create non-finite results or false convergence.
- Failure diagnostics identify the exact seed and configuration.
- The full calibration grid can be exercised on development seeds only without an unhandled solver exception.
- No calibration or confirmatory seed is used for debugging or solver selection.
- A new protocol defines fresh calibration and confirmatory seed ranges; the v0.1.2 one-shot run is not retried.

## 6. Governance and current decision

**Decision: stop. Do not run another calibration or any confirmatory evaluation yet.**

This report documents the failed v0.1.2 calibration attempt. It does not authorise:
- modifying Candidate B or Candidate A;
- changing the v0.1.2 mathematical review or frozen protocol;
- rerunning calibration seeds 2101–2120;
- running confirmatory seeds 3001–3020 or null seeds 4001–4020;
- removing the one-shot claim or bypassing the execution guard;
- merging or promoting the experiment.

The next decision, if authorised, should be a v0.1.3 mathematical/solver review and development-only verification plan. Only after that review is accepted should any new implementation or new experiment be considered.
