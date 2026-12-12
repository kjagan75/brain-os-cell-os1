# CLM v0.1.2 — Mathematical Review: Compact Predictive Representations

**Status:** Reviewed mathematical proposal; frozen for the v0.1.2 protocol.  
**Branch:** `brain-os-core-learning-model-v0-1`  
**Baseline:** CLM v0.1 and v0.1.1 source, protocols, results and artifacts remain unchanged.  
**Implementation:** Not authorised by this document.  
**Scope:** Review the selector and representation objective only. No EHN, V0.3, E004, task-engine or production-memory changes.

## 1. Decision summary

CLM v0.1.1 demonstrates useful held-out prediction inside a supplied 64-feature grammar, but every confirmatory seed selected the full 16-feature budget. The present selector does not adequately discount candidate information already explained by selected features, and its stopping threshold is fixed rather than being an explicit total-model complexity objective.

v0.1.2 will compare two predeclared selectors on the same candidate grammar and data:

1. **A — Conditional forward selection:** select a feature by its regularised incremental reduction in squared error after accounting for the currently selected set; stop using an explicit complexity objective.
2. **B — Elastic-net sparse readout:** fit all standardised candidates with a predeclared L1/L2 regularisation grid and select the regularisation strength using calibration-only predictive error plus a one-standard-error parsimony rule.

The existing v0.1.1 selector remains the frozen historical comparator. No selector is presumed superior. The confirmatory comparison will decide whether either candidate earns further development.

## 2. What the current mathematics does and does not establish

The current learner constructs a fixed dictionary:

\[
\phi(x,a)=[1,x_1,\ldots,x_8,a_1,a_2,
\{x_ix_j\}_{i\le j},
\{x_ia_j\},a_1a_2].
\]

It accumulates the Gram matrix \(G=\sum_t\phi_t\phi_t^T\), cross-vector \(c=\sum_t\phi_ty_t\), and \(s_y=\sum_ty_t^2\). These sufficient statistics are valid for linear readout fitting over this fixed dictionary.

The model selects predictive basis functions from an experimenter-supplied vocabulary. It does **not** yet discover arbitrary concepts, recover a unique latent state, or invent an unconstrained representation. Correlated sensor channels can make multiple different feature subsets predict similarly. A selected feature is therefore a predictive component, not automatically a semantic concept or causal mechanism.

## 3. Finding 1 — current greedy score does not measure conditional information

Let \(S\) be the currently selected feature indices, with regularised matrix

\[
A_S=G_{SS}+\Lambda_S,
\qquad
w_S=A_S^{-1}c_S.
\]

For an unselected candidate \(j\), define its residual cross-correlation and residual energy:

\[
r_j=c_j-G_{jS}A_S^{-1}c_S,
\]

\[
d_j=G_{jj}+\lambda_j-G_{jS}A_S^{-1}G_{Sj}.
\]

For the corresponding quadratic ridge objective, the incremental reduction in its optimised objective from adding candidate \(j\) is

\[
\Delta_j=\frac{r_j^2}{d_j},
\]

provided \(d_j\) is positive and numerically resolvable. This is the Schur-complement form of the conditional gain. It discounts the component of candidate \(j\) already explained by the selected set.

The v0.1.1 implementation instead divides the squared residual correlation by the candidate's original diagonal energy (plus a small ridge constant). That denominator does not subtract the candidate's explained component. Under collinearity it can misstate the incremental value of a candidate and encourage redundant selections.

**Review decision:** conditional gain is mathematically better aligned with the question “what new predictive information does this feature add?” It is a candidate selector, not proof that the resulting subset is globally optimal.

Numerical requirements:
- use a stable Cholesky solve when positive definite, with a documented fallback;
- never explicitly form a matrix inverse;
- detect near-zero conditional energy and reject the candidate;
- use a scale-aware tolerance fixed before evaluation;
- report condition estimates, rejected candidates and non-finite events;
- do not silently turn failed solves into zero coefficients.

## 4. Finding 2 — use an explicit total complexity objective

A fixed threshold based on the base-model residual variance does not explicitly price the complete selected model, and it does not change as the model grows.

For selector A, define the training fit objective for a subset \(S\):

\[
L(S)=\frac{1}{n}\left(s_y-2c_S^Tw_S+w_S^TG_{SS}w_S\right),
\]

where \(w_S\) minimises the declared ridge-regularised fit objective. Define the selection objective:

\[
J_A(S)=L(S)+\kappa\,\frac{|S\setminus S_0|\log(n)}{n},
\]

where \(S_0\) is the mandatory base set, and \(\kappa\) is chosen only from the frozen calibration grid. The incremental candidate is accepted only when it reduces \(J_A\). The mandatory base terms are reported separately and are not charged as discovered nonlinear features.

The precise implementation must ensure the loss and penalty use consistent scaling. The protocol freezes the grid and selection rule; no threshold may be adjusted after confirmatory results.

This is an operational complexity-penalised forward-selection criterion, not a claim that the selected model is the true generative equation.

## 5. Candidate B — elastic-net sparse readout

Candidate B minimises:

\[
\min_{\beta_0,\beta}
\frac{1}{2n}\|y-\beta_0\mathbf{1}-X\beta\|_2^2
+\alpha\rho\|\beta\|_1
+\frac{\alpha(1-\rho)}{2}\|\beta\|_2^2.
\]

- The intercept is unpenalised.
- Non-intercept columns are centred and scaled using training data only.
- \(\rho\) is selected from a small frozen grid, including a ridge-like and lasso-like setting.
- The \(\alpha\) grid is generated from the training data only by a documented deterministic rule.
- Fit with deterministic coordinate descent or another numerically validated solver.
- Convert coefficients back to original feature units for prediction and reporting.
- Count active features using a predeclared scale-aware coefficient threshold.
- Report coefficient paths, convergence, iteration counts and feature stability.

Elastic net is included because L1 encourages sparsity while L2 can reduce instability when predictors are correlated. It does not guarantee unique semantic features; correlated variables may still substitute for one another.

The implementation must be tested against a small reference solver on well-conditioned and deliberately collinear fixtures before benchmark use.

## 6. Calibration and stability

The calibration procedure must distinguish predictive fit from representation stability.

For each candidate selector:
1. Fit using training data only.
2. Evaluate on five fixed, independently generated calibration blocks.
3. Record mean absolute error, per-block error, selected feature count and selected feature identities.
4. Choose the simplest candidate whose mean calibration MAE is within one standard error of the lowest mean calibration MAE.
5. Where candidates have equal complexity, choose lower calibration MAE; remaining ties use the predeclared deterministic ordering.
6. Refit the chosen configuration using training plus calibration data.
7. Freeze it before confirmatory evaluation.

Report selection frequency and pairwise Jaccard similarity across the five calibration resamples. These are diagnostics, not acceptance substitutes. Low feature identity stability with stable predictions must be reported as predictive equivalence under a non-identifiable representation, not as stable concept discovery.

No confirmatory held-out outcome may influence model choice, feature threshold, standardisation, solver settings or reporting decisions.

## 7. Data and representation safeguards

- Keep the existing eight-sensor/two-action/64-candidate grammar fixed for this experiment.
- Do not provide latent factors, hidden mapping matrices, generator coefficients or hidden regime labels to the learner.
- Fit centring/scaling from training data only; apply those values unchanged to calibration and held-out rows.
- Preserve the existing prequential ordering: prediction before outcome, update only after outcome.
- The confirmatory held-out stream is never used for fitting, calibration, feature selection or adaptation.
- Keep the v0.1.1 model and benchmark available as an unchanged comparator.
- Do not introduce PCA, latent-state supervision, semantic labels, new neuron types or a new feature grammar in this increment.

## 8. Mathematical and scientific limits

Even if v0.1.2 passes, the claim is limited to compact predictive feature selection within this known synthetic grammar and environment family. It does not establish:
- autonomous invention of arbitrary representations;
- semantic understanding or language learning;
- causal discovery in an open world;
- robust continual learning;
- general intelligence.

A successful compact selector is a necessary engineering improvement for the present experiment, not the final BRAIN-OS learning objective.

## 9. Required implementation correctness tests

Before any benchmark:
- conditional gain equals the direct difference in regularised objective on small well-conditioned matrices;
- conditional gain approaches zero for a duplicate feature after its twin is selected;
- near-collinear and rank-deficient cases remain finite and deterministic;
- the elastic-net solver matches a trusted small reference calculation within a frozen tolerance;
- standardisation uses training-only statistics;
- intercept is not penalised;
- zero-variance columns are handled deterministically;
- selection and calibration never read confirmatory outcomes;
- feature-count and coefficient-threshold semantics are consistent;
- persisted model restores predictions and continues learning;
- no raw observation rows are retained by the learner;
- all outputs are finite and resource accounting is present.

## 10. Decision

Proceed only to the frozen v0.1.2 validation protocol. This review does not authorise implementation, benchmark execution, held-out evaluation, merge, PR promotion or integration. Those require separate user approval after the protocol is inspected.
