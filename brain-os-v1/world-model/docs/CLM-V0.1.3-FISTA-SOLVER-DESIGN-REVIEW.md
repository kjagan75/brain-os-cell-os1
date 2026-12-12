# CLM v0.1.3 — FISTA Solver Design Review

**Status:** Design review only; implementation not authorised  
**Date:** 2026-12-12

## 1. Alignment

The BRAIN-OS objective is to learn reusable relationships from experience, retain them, predict outcomes, use prediction errors to improve, and transfer to unfamiliar cases on a low-resource machine without an LLM supplying the answer.

The current CLM is a narrow learning component, not the whole brain. It has a fixed 64-feature candidate grammar (11 base terms plus 53 nonlinear terms), online sufficient statistics, feature selection, and SQLite persistence. It tests whether a useful relationship can be selected and learned within that supplied grammar. It does not yet invent arbitrary representations.

The immediate solver work is not a change to that objective. It is necessary numerical engineering so that the sparse readout can be trained reliably and evaluated fairly. A solver that does not reach the stated optimum cannot support trustworthy scientific conclusions.

## 2. Objective — unchanged

For training-only centred response and training-only standardised feature matrix:

\[
F(\beta)=\frac{1}{2n}\|y_c-X\beta\|_2^2
+\alpha\rho\|\beta\|_1
+\frac{\alpha(1-\rho)}{2}\|\beta\|_2^2.
\]

Using existing sufficient statistics \(G=X^TX\), \(c=X^Ty_c\), and \(s_y=y_c^Ty_c\):

\[
F(\beta)=\frac{s_y-2\beta^Tc+\beta^TG\beta}{2n}
+\alpha\rho\|\beta\|_1
+\frac{\alpha(1-\rho)}{2}\|\beta\|_2^2.
\]

Write \(f\) for the smooth quadratic and \(g(\beta)=\alpha\rho\|\beta\|_1\). The gradient and Lipschitz constant are:

\[
\nabla f(\beta)=\frac{G\beta-c}{n}+\alpha(1-\rho)\beta,
\qquad
L=\lambda_{\max}\left(G/n+\alpha(1-\rho)I\right).
\]

A safe deterministic upper bound for \(L\) is the maximum absolute row sum of this symmetric matrix (Gershgorin). It may be conservative, so record it and measure runtime. Do not use an unverified power-iteration estimate as a guaranteed upper bound.

## 3. FISTA iteration

Let \(S_\tau(v)=\operatorname{sign}(v)\max(|v|-\tau,0)\) be element-wise soft thresholding. Initialise \(\beta_0=z_0=0\), \(t_0=1\):

\[
\beta_{k+1}=S_{\alpha\rho/L}\left(z_k-\nabla f(z_k)/L\right),
\]

\[
t_{k+1}=\frac{1+\sqrt{1+4t_k^2}}{2},
\qquad
z_{k+1}=\beta_{k+1}+\frac{t_k-1}{t_{k+1}}(\beta_{k+1}-\beta_k).
\]

Use deterministic monotone restart: if the accelerated candidate increases the full objective beyond a small numerical allowance, discard that candidate, reset momentum at the last accepted iterate, and take a non-accelerated proximal-gradient step. If even that step increases the objective, treat it as a numerical/design failure. The objective and tolerances must not change.

Warm-start each lower-alpha fit from the previous converged solution. Record iterations, restarts, objective evaluations and elapsed time.

## 4. Convergence and correctness

At every stopping check, calculate the full 63-coordinate KKT residual. For \(|\beta_j|>10^{-10}\):

\[
r_j=|\nabla f(\beta)_j+\alpha\rho\operatorname{sign}(\beta_j)|.
\]

For a zero coefficient:

\[
r_j=\max(0,|\nabla f(\beta)_j|-\alpha\rho),
\qquad r_{KKT}=\max_j r_j.
\]

Retain the frozen limits: coefficient-change \(\leq10^{-7}\), full KKT residual \(\leq10^{-7}\), maximum 20,000 iterations, zero epsilon \(10^{-10}\). Do not rely only on objective stability or coefficient movement. Check finite values, objective monotonicity of accepted iterates, deterministic repeatability and the pure-Lasso endpoint \(\rho=1\).

## 5. Independent OSQP comparison

Use the existing test-only OSQP QP formulation on exactly the same seed-5001 rows, scaling and sufficient statistics. Compare:
- objective including the response-only constant \(s_y/(2n)\);
- predictions on identical training and fixed probe rows;
- full KKT residual;
- solver status/residuals, iterations and runtime.

Do not require coefficient identity or identical active sets where predictors are collinear. Require objective and prediction agreement within predeclared tolerances. OSQP remains a test oracle, not a production dependency.

## 6. Small validation sequence

1. Analytic one- and two-feature fixtures.
2. Pure Lasso, elastic-net interior and ridge-dominant cases.
3. Duplicate and near-collinear columns.
4. Objective/restart behaviour and deterministic repeatability.
5. Cold-start versus warm-start objective/prediction agreement.
6. Exact seed-5001, rho=1, alpha index 14 comparison with OSQP.
7. Only if seed 5001 passes, run development alpha paths for seeds 5001–5010.

**Pass:** both frozen stopping conditions, deterministic behaviour and OSQP objective/prediction agreement on seed 5001.  
**Partial:** fixtures pass but seed 5001 does not; record and stop.  
**Fail:** incorrect objective/KKT, nonfinite results, nondeterminism or reference disagreement.

No calibration or confirmatory seeds are allowed in this increment.

## 7. Authorisation boundary

This review authorises no code changes or experiment execution. It does not authorise calibration seeds 5101–5120, confirmatory interaction seeds 6001–6020, null seeds 7001–7020, workflow dispatch, PR, merge or promotion. Keep the v0.1.3 objective, feature grammar, seed partitions and tolerances unchanged.
