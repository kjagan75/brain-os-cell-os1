# E2E-10.2 — Held-out Validation and Statistical Reporting

Branch: `brain-os-e2e-10-2-validation`
Base: `brain-os-e2e-10-hidden-variables`
Status: validation-hardening increment started; do not merge until exact-head CI and evidence are inspected.

## Objective
Strengthen E2E-10 v0.1 without changing its simulator, learner, results, or historical evidence. This increment tests whether the initial synthetic result survives a predeclared held-out evaluation and reports uncertainty rather than only point estimates.

## Frozen protocol
- Training seeds: 1–20; held-out evaluation seeds: 1001–1020. No seed overlap.
- Preserve the existing 3 worlds and both missingness conditions.
- Keep existing v0.1 gates and results as historical evidence; do not overwrite them.
- Use only held-out predictions for final performance reporting. Do not tune thresholds on held-out outcomes.
- The evaluator may know world labels; learner-facing records may not contain labels, hidden variables, generating equations, or oracle fields.
- Report Wilson 95% intervals for proportions and ECE for confidence calibration.
- Report coverage and selective accuracy separately; abstentions are not counted as correct predictions.
- Report all per-world/per-condition cells and preserve failures.\n- Report confidence calibration separately; the initial held-out ECE was 0.2084 and is a warning, not a passed calibration result.

## Work items
- [x] Create isolated E2E-10.2 branch from E2E-10 v0.1.
- [x] Add reusable statistical reporting primitives: Wilson intervals, ECE, coverage and selective accuracy.
- [x] Add train/held-out seed split contract and learner-input leakage audit.
- [ ] Integrate held-out evaluation into the executable benchmark.
- [x] Add an equal-budget random vs uncertainty-guided intervention policy comparator; policy chooses the arm with fewer observed non-missing outcomes, with seeded random tie-breaks.
- [ ] Run paired held-out benchmark and publish complete per-world/per-condition results.
- [ ] Review calibration, coverage, confidence intervals and leakage audit from exact-head CI.

## Acceptance gates
1. Train and held-out seed sets are disjoint and deterministic.
2. Learner input schema rejects world labels, latent values, generating equations and oracle outputs.
3. ECE and Wilson intervals are calculated and tested against known examples.
4. Coverage and selective accuracy are reported independently.
5. Random and evidence-guided policies receive exactly equal intervention budgets before any comparative claim is made.
6. Existing E2E-10 v0.1 tests and evidence remain unchanged.

## Guardrails and limitations
- The current learner is a difference-in-means estimator, not a learned general latent-variable model.
- Its confidence score is heuristic. ECE must be reported as a diagnostic; passing a small synthetic ECE gate does not establish real-world calibration.
- The evidence-guided policy is an adaptive allocation heuristic, not Bayesian optimal experimental design: it selects the intervention arm with fewer observed non-missing outcomes to reduce imbalance in estimator precision. The random baseline selects either arm with probability 0.5. Both receive exactly 600 intervention requests per case; missing outcomes still consume budget.
- No merge to main, no merge of E2E-10.2, and no AGI claim without explicit approval and appropriate evidence.
