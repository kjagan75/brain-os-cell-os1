# CLM v0.1.3 — Elastic-Net Solver Reliability Review and Implementation

**Status:** Approved implementation increment; development validation only.  
**Parent:** CLM v0.1.2 failure-review commit `85e0e5b0bba3fc2fb5404c457171aaf6b8edf809`  
**Branch:** `brain-os-core-learning-model-v0-1-3`  
**Frozen v0.1.2:** Preserved unchanged.  
**Execution boundary:** No calibration or confirmatory seed execution is authorised by this implementation.

## 1. Objective

Resolve the Candidate B convergence and observability defects exposed by the failed v0.1.2 calibration attempt, without changing the statistical learning objective or candidate feature grammar.

The v0.1.3 implementation is a solver-engineering increment. It is not a new scientific result and does not authorise calibration, confirmatory evaluation, merge or promotion.

## 2. Objective retained

For centred response (y_c) and centred, training-standardised design (X), retain:

[
F(\beta)=\frac{1}{2n}\|y_c-X\beta\|_2^2
+\alpha\rho\|\beta\|_1
+\frac{\alpha(1-\rho)}{2}\|\beta\|_2^2.
]

For (G=X^TX), (c=X^Ty_c), the coordinate update remains:

[
\beta_j\leftarrow
\frac{S((c_j-\sum_{k\ne j}G_{jk}\beta_k)/n,\alpha\rho)}
{G_{jj}/n+\alpha(1-\rho)}.
]

No changes to alpha grid, rho grid, feature dictionary, scaling semantics, intercept treatment, coefficient activity threshold or data partitions are included in this increment.

## 3. Convergence criterion

Coefficient-change alone is not a sufficient optimality certificate. Add the coordinate-wise KKT residual.

Let the smooth gradient be:

[
g_j(\beta)=\frac{(G\beta-c)_j}{n}+\alpha(1-\rho)\beta_j.
]

For nonzero coefficients, the KKT condition is:

[
g_j+\alpha\rho\operatorname{sign}(\beta_j)=0.
]

For zero coefficients:

[
|g_j|\leq\alpha\rho.
]

Define maximum KKT violation:

[
R_{KKT}=\max_j
\begin{cases}
|g_j+\alpha\rho\operatorname{sign}(\beta_j)|,&|\beta_j|>\epsilon_0,\\
\max(0,|g_j|-\alpha\rho),&|\beta_j|\leq\epsilon_0.
\end{cases}
]

The solver may declare convergence only when both:
- maximum coefficient change in a complete sweep is at most the configured coefficient tolerance;
- (R_{KKT}\leq\tau_{KKT}\), using a separately configured, documented tolerance.

The KKT check scans every active and inactive coordinate. This full scan is the safety check against an active-set false convergence. No heuristic screening is allowed to certify convergence.

## 4. Warm-started regularisation path

For each seed and each rho independently:
- process alpha configurations from largest to smallest, matching the frozen alpha-grid order;
- initialise the first fit at zero;
- initialise each following alpha fit from the preceding converged coefficient vector;
- reject a warm start if its dimension is wrong or any value is non-finite;
- record whether the fit was warm-started and the preceding alpha index.

Warm starts change only the numerical starting point. Each fit still minimises the same convex objective at its own frozen alpha/rho. A cold-start reference fixture must agree in objective and KKT residual within fixed tolerances.

The calibration harness retains fail-closed behaviour: any failed configuration invalidates the calibration attempt. It must not skip failed configurations and select from the remainder.

## 5. Failure diagnostics

Any non-convergence exception must carry a structured diagnostic payload containing:
- seed (added by calibration harness);
- rho, alpha index, alpha fraction, alpha and alphaMax;
- iteration count and maximum coefficient change;
- KKT residual and configured KKT tolerance;
- objective value;
- active coefficient count;
- warm-start flag and source alpha index;
- convergence status.

Error messages must preserve this context through Python/PowerShell/Node workflow logs. No silent fallback, automatic alpha adjustment, hidden ridge addition or solver failure suppression.

## 6. Tests required

Development-only tests:
1. Closed-form orthogonal one-coordinate solution.
2. Correlated and near-collinear predictors.
3. Exact duplicate columns and non-unique pure-Lasso coefficient identities.
4. Zero-variance columns.
5. KKT residual is small for a converged fit and detects a deliberately non-optimal coefficient vector.
6. Warm-start and cold-start fits agree in objective and KKT residual.
7. Descending alpha path is deterministic and warm-start ordering is correct.
8. Non-convergence diagnostic includes all solver fields and calibration seed/configuration context.
9. Existing persistence/restart tests remain valid.
10. Full existing world-model and shared-core CI passes.

Tests must use development fixtures/seeds only. No seeds 2101–2120, 3001–3020 or 4001–4020 may be generated for implementation debugging.

## 7. Numerical interpretation

Pure Lasso ((\rho=1)) remains in the frozen v0.1.2 candidate grid. Do not remove it or silently introduce L2 regularisation. Coefficient identity can be non-unique for duplicate columns; the solver should be judged by objective and KKT optimality, while feature identity instability is reported separately.

A high Gram condition estimate is diagnostic, not itself proof of failure. Report it where feasible, but do not claim a unique semantic representation from stable predictions.

## 8. Acceptance and stop conditions

Implementation is ready for a separate calibration authorisation only if:
- all numerical/reference tests pass;
- all solver outputs and diagnostics are finite;
- KKT conditions are satisfied for every declared converged fit;
- warm-start and cold-start objectives agree within the frozen test tolerance;
- development-only alpha paths complete deterministically;
- no calibration or confirmatory data is accessed;
- all existing CI checks pass.

If any development fixture fails, stop and revise the solver before requesting calibration approval.

## 9. Explicit non-authorisations

This document and implementation do not authorise:
- retrying v0.1.2 calibration or reusing its one-shot marker;
- generating calibration seeds 2101–2120;
- generating confirmatory interaction seeds 3001–3020 or null seeds 4001–4020;
- changing v0.1.2 source, results or frozen protocol;
- modifying main, creating a PR, merging, or integrating.

A new experiment requires a separately reviewed v0.1.3 validation protocol with fresh calibration and confirmatory seed partitions, followed by explicit user authorisation.
