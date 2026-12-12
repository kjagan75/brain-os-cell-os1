# CLM v0.1.3 — Solver Design Review

**Status:** Design decision for the next development-only increment.  
**Branch:** `brain-os-core-learning-model-v0-1-3`  
**Scope:** Solver design and development validation only.  
**Not authorised by this document:** solver code changes, calibration, confirmatory evaluation, branch merge, PR promotion or integration.

## 1. Decision summary

Use three methods for distinct purposes:

1. **Primary solver candidate:** active-set cyclic coordinate descent with periodic full KKT checks and repair.
2. **Independent correctness reference:** formulate the exact same elastic-net objective as a convex quadratic program and solve it with OSQP on the exact same development data and training-only scaling.
3. **Coordinate-order experiment:** compare deterministic cyclic order with largest-current-KKT-violation-first order as a development-only ablation.

Do not implement safe screening in this increment. With 63 regularised predictors, the overhead and additional proof burden are not justified until the simpler active-set design has measured performance. Do not use heuristic strong rules to discard predictors.

This design retains the current elastic-net objective, feature grammar, scaling, alpha/rho grid, frozen solver tolerances and data partitions.

## 2. Current failure and what it establishes

The v0.1.3 development alpha-path sweep failed on development seed 5001, pure Lasso (`rho=1.0`), alpha index 14/20, alpha approximately `0.00147095`. The fit reached 20,000 sweeps with KKT residual and maximum coefficient change approximately `3.17e-7`, above the frozen `1e-7` limits.

This establishes that the current warm-started cyclic solver does not complete every required development fit under the frozen limits. It does not establish that the objective is wrong, that every Candidate B configuration fails, or that calibration-selected configurations would fail. No calibration or confirmatory partition was used.

The latest recorded workflow, [#48989825928](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48989825928), passed the shared-core job and failed the CLM development alpha-path job. Its 76/76 world-model unit tests passed before the development path failed.

## 3. Mathematical objective retained

For centred response (y_c), centred and training-standardised design matrix (X), (n) training observations and coefficient vector (eta), retain:

[
F(\beta)=\frac{1}{2n}\|y_c-X\beta\|_2^2
+\alpha\rho\|\beta\|_1
+\frac{\alpha(1-\rho)}{2}\|\beta\|_2^2.
]

With sufficient statistics (G=X^TX), (c=X^Ty_c), and (s_y=y_c^Ty_c):

[
F(\beta)=\frac{s_y-2\beta^Tc+\beta^TG\beta}{2n}
+\alpha\rho\|\beta\|_1
+\frac{\alpha(1-\rho)}{2}\|\beta\|_2^2.
]

The smooth gradient is:

[
q(\beta)=\frac{G\beta-c}{n}+\alpha(1-\rho)\beta.
]

The coordinate minimiser remains:

[
\beta_j\leftarrow
\frac{S\left((c_j-\sum_{k\ne j}G_{jk}\beta_k)/n,\alpha\rho\right)}
{G_{jj}/n+\alpha(1-\rho)}.
]

The KKT violation for each coordinate is:

[
v_j=
\begin{cases}
|q_j+\alpha\rho\,\mathrm{sign}(\beta_j)|,&|\beta_j|>\epsilon_0,\\
\max(0,|q_j|-\alpha\rho),&|\beta_j|\leq\epsilon_0.
\end{cases}
]

A fit is converged only when the maximum coefficient change over a complete sweep is at most (10^{-7}) **and** the maximum KKT violation over all active and inactive predictors is at most (10^{-7}). Keep the frozen maximum of 20,000 complete sweeps and zero-coefficient classification epsilon (10^{-10}). Do not loosen these values to make the development path pass.

## 4. Primary candidate: active-set coordinate descent with KKT repair

Proposed deterministic algorithm:

1. Start the largest-alpha fit at zero. For each lower alpha, warm-start from the preceding converged solution for the same seed and rho.
2. Initialise the active set from nonzero warm-start coefficients. If it is empty, begin with the coordinate having the largest KKT violation.
3. Perform deterministic cyclic coordinate updates over the active set.
4. After each active-set sweep (or a measured small batch of sweeps), compute the KKT violation for **all 63 regularised predictors** using the Gram statistics.
5. Add every inactive predictor whose KKT violation exceeds the frozen tolerance to the active set. Never permanently discard an inactive predictor based only on a heuristic.
6. Continue until a complete active-set sweep meets the coefficient-change condition and a full 63-coordinate KKT scan meets the KKT condition.
7. Record active-set size, additions per repair, full-scan count, total coordinate updates, objective, KKT residual, coefficient change, elapsed time and warm-start provenance.

Correctness invariant: no fit can be declared converged from active-set convergence alone. The full KKT scan is mandatory and includes every eligible predictor.

Use deterministic tie-breaking by feature index. Keep zero-variance columns fixed at zero as already specified by training-only scaling.

## 5. Coordinate-selection order experiment

Compare two orders on the same regenerated development training rows:

- **A — active-set cyclic:** fixed feature-index order; primary candidate.
- **B — active-set largest-violation-first:** update the active coordinate with the largest current absolute KKT violation, with deterministic feature-index tie-breaking. Recompute or maintain gradients consistently after each update.

Both variants must use identical objective, warm starts, full KKT repair, stopping rules and iteration accounting. Compare objective, full KKT residual, predictions, total coordinate updates, wall time and peak memory. A faster iteration count is not automatically a faster solver; report total elapsed time.

Do not add random coordinate ordering in this increment. Deterministic reproducibility is more valuable for this small feature dimension.

## 6. Independent OSQP reference formulation

Build a reference-only convex QP from the exact same centred sufficient statistics. This does not enter the BRAIN-OS production learning loop.

Let (p=63), and introduce (t\in\mathbb{R}^p). Define (z=[\beta;t]\in\mathbb{R}^{2p}). Ignoring the constant (s_y/(2n)), which does not affect the minimiser, solve:

[
\min_{\beta,t}\quad
\frac12\beta^T\left(\frac Gn+\alpha(1-\rho)I\right)\beta
-\frac{c^T\beta}{n}
+\alpha\rho\,\mathbf{1}^Tt
]

subject to:

[
\beta-t\leq0,\qquad -\beta-t\leq0.
]

In OSQP standard form, use:

[
P=\begin{bmatrix}G/n+\alpha(1-\rho)I&0\\0&0\end{bmatrix},
\quad
q=\begin{bmatrix}-c/n\\\alpha\rho\mathbf{1}\end{bmatrix},
\quad
A=\begin{bmatrix}I&-I\\-I&-I\end{bmatrix},
\quad l=-\infty,\quad u=0.
]

The two inequality blocks enforce (t_j\geq|\beta_j|). This formulation also covers pure Lasso ((\rho=1)); do not add hidden ridge regularisation. Include the omitted constant (s_y/(2n)) when comparing the full objective values.

Reference comparison requirements:

- Generate the exact same seed-5001 development training rows and apply exactly the same training-only centring/scaling as the coordinate solver.
- Construct (G,c,s_y) from those same rows; do not compare different samples or different preprocessing.
- Compare full objective, predictions on the same training probes, KKT residual of the coordinate solution, and OSQP primal/dual residuals and status.
- For duplicate or near-duplicate columns, coefficient vectors and selected feature identities may differ because the optimum can be non-unique or poorly conditioned. Judge objective, predictions and optimality first; report coefficient/support differences rather than requiring exact coefficient identity.
- Freeze numerical comparison tolerances in the test specification before running the reference fixture.
- OSQP is a development/test oracle only. It is not a new runtime dependency of BRAIN-OS.

## 7. Safe screening decision

Defer safe screening.

Strong screening rules are heuristic and can discard a feature that should be active. They are unacceptable unless every discarded feature is subsequently checked and re-admitted when KKT-violating; at that point, the benefit over the simpler active-set repair must be measured.

Gap Safe screening has a mathematical guarantee when its dual-feasibility and duality-gap assumptions are satisfied. However, the current implementation must first derive and test the correct dual certificate for the exact elastic-net objective, including the pure-Lasso endpoint, centring, scaling and sufficient-statistic representation. Do not apply a pure-Lasso screening rule to elastic-net configurations without a derivation.

Only consider Gap Safe in a later increment if active-set profiling shows a meaningful bottleneck and a reference-tested dual bound can be computed reliably from the retained sufficient statistics.

## 8. Development-only validation plan

Use only development seed 5001 initially, then the existing development partition 5001–5010 after the single-seed reference fixtures pass. Do not generate or inspect calibration seeds 5101–5120 or confirmatory seeds 6001–6020 / 7001–7020.

Required fixtures:

1. Orthogonal predictors with a known closed-form solution.
2. Correlated and near-collinear predictors.
3. Exact duplicate columns at pure Lasso and elastic-net rho values.
4. Zero-variance predictors.
5. A deliberately non-optimal coefficient vector rejected by KKT checks.
6. Active-set repair where a previously inactive coordinate violates KKT and must be admitted.
7. Warm-started and cold-started solutions agree in objective and KKT status.
8. OSQP reference agrees in objective and predictions within predeclared tolerances.
9. Deterministic repeated runs produce the same result and diagnostics.
10. Full existing world-model and shared-core CI remains green.

Report both per-fit and aggregate metrics: convergence, objective, KKT residual, coefficient change, number of sweeps, coordinate updates, full scans, active-set size, runtime, memory and prediction differences.

Stop if the reference formulation is not independently validated, any converged result fails a full KKT scan, a solver produces non-finite values, or any development path fails the frozen limits. Do not proceed to calibration.

## 9. Agile delivery decision

Keep this increment deliberately narrow:

- **Now:** approve this design, then implement the OSQP reference fixture and active-set cyclic solver with full KKT repair.
- **Next:** validate on seed 5001, then run the full development-only 5001–5010 alpha paths.
- **After that:** compare greedy ordering only if the active-set baseline is correct; retain it only if measured total runtime improves without changing objective/optimality.
- **Later:** revisit safe screening only if profiling justifies it.
- **Only after development passes:** request separate authorisation for the one-shot calibration. Calibration and confirmatory execution remain separate approvals.

No code has been changed by this design review. No calibration or confirmatory data has been generated. No PR, merge, promotion or integration is authorised.
