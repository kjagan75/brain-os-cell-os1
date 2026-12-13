# E2E-10.3 — Confidence Calibration and Missing-Outcome Robustness

Status: implementation of all three experimental modules is staged; exact-head CI and experimental outputs exist. Calibration is not accepted yet because the pilot calibration labels contain only correct predictions (one-class data), making confidence calibration unidentifiable.
Branch: `brain-os-e2e-10-3-calibration-missingness`
Base: `brain-os-e2e-10-2-validation` at `ae63e8b530875716acc1c0ffce3f6123f6b1eb5f`.
Parent PR: #131 (draft, open, unmerged).
No merge to E2E-10 v0.1, PR #131, or main without explicit approval.

## Objective

Address the two unresolved weaknesses exposed by E2E-10.2 before treating its causal decisions as reliable:
1. Confidence is heuristic and poorly calibrated (held-out ECE 0.208415).
2. The complete-case difference-in-means estimator can be biased when outcome observation depends on the outcome.

Also add a principled, explicitly bounded information-gain intervention policy comparison. The policy must compete against random allocation at the same intervention budget. No adaptive-policy advantage is assumed.

## Frozen baseline

- Preserve E2E-10 v0.1, E2E-10.2 source, results, failed runs, and evidence.
- Keep the original three synthetic worlds and both missingness conditions as historical comparators.
- Do not change the original learner or overwrite E2E-10.2 results.
- Retain the current raw confidence score as a baseline; calibrated confidence is an additional output.
- Keep learner-facing rows free of world labels, latent variables, simulator equations, and oracle fields.
- The current seed ranges 1–20 and 1001–1020 remain historical. E2E-10.3 uses new, non-overlapping calibration and final-evaluation seeds.

## Workstream A — Confidence calibration

- Calibration seeds: 2001–2200.
- Final evaluation seeds: 3001–3200.
- Each seed/world contributes a baseline stratum (600 interventions, noise scale 1) and a predeclared high-noise stress stratum (120 interventions, noise scale 5). This difficulty mixture is identical across calibration and final sets; only the seed ranges differ.
- Use calibration data only to fit the calibration mapping. Do not tune it on final evaluation outcomes.
- Preserve raw confidence and add a separately reported calibrated confidence.
- Evaluate with ECE, Brier score, log loss, reliability bins, and Wilson intervals for classification.
- Compare raw vs calibrated confidence on the same final cases.
- Report class balance and calibration-set size. Calibration is not identifiable unless the calibration set contains both correct and incorrect predictions; a one-class calibration set must fail the calibration claim even if the apparent Brier score improves.
- If the frozen 600-intervention primary task produces no errors, add a separately predeclared difficulty-stratified stress slice (e.g. lower intervention budgets and/or a higher-noise condition) with its own calibration and final seed split. Do not mix or tune on the final evaluation set.
- If calibration is unstable, lacks both classes, or is worse than raw confidence, preserve that negative result and do not claim calibration success.
- Calibration is for this bounded synthetic task only; it is not evidence of real-world calibrated beliefs.

## Workstream B — Missing-outcome robustness

- Treat value-dependent missingness as outcome-dependent missingness (MNAR), not silently as MCAR/MAR.
- Report observation rate by randomized intervention arm and by world/condition.
- Retain complete-case difference-in-means as the baseline and quantify its bias against simulator truth in evaluation-only reporting.
- Add a predeclared sensitivity analysis for unobserved outcomes. State the assumptions and show the effect estimate / interval across the sensitivity range.
- The learner must not receive hidden outcomes, missingness-generating equations, world labels, or simulator truth.
- If the causal-effect conclusion changes within the declared sensitivity range, report the result as sensitivity-dependent / undetermined rather than asserting a causal effect.
- Include MCAR as a negative-control condition. Do not claim point identification under MNAR without defensible assumptions.

## Workstream C — Information-gain intervention selection

- Define a transparent, bounded hypothesis family for the three existing worlds. Document exactly which candidate mechanisms and noise assumptions are supplied to the selector.
- Maintain a posterior over those hypotheses from learner-visible observations only.
- For each candidate intervention, calculate expected posterior entropy reduction, including the probability of a missing outcome; select the action with the greatest expected information gain.
- Compare against seeded random allocation with identical per-case intervention budgets and common random-number evaluation where valid.
- Report classification, effect-estimation error, coverage, calibration, intervention counts, paired differences and uncertainty.
- The policy is a bounded Bayesian experiment selector, not open-world causal discovery or general autonomous science. If it does not beat random, retain that result.

## Acceptance gates

1. Calibration and final seed sets are deterministic, disjoint, and validated by tests.
2. Calibration mapping is fitted only on calibration seeds; final evaluation data is never used for fitting or threshold selection.
3. Raw and calibrated ECE, Brier score, log loss, reliability bins, and Wilson intervals are reported on final evaluation cases.
4. Calibration must improve a predeclared proper scoring metric (Brier score) over raw confidence on final evaluation, with paired uncertainty reported; otherwise the calibration gate fails and the negative result is retained.
5. MNAR arm-specific observation rates and complete-case bias are reported separately from MCAR.
6. Sensitivity analysis is tested on known synthetic cases and causes abstention when the sign/conclusion is not robust across the predeclared range.
7. Bayesian information-gain and random policies use exactly equal intervention budgets; posterior updates use only learner-visible data.
8. The comparison reports paired outcomes and uncertainty; no superiority claim unless the predeclared paired interval supports it.
9. Calibration labels include both correct and incorrect outcomes; otherwise the calibration gate is explicitly not identifiable and cannot pass.
10. Existing E2E-10.2 tests and evidence remain unchanged; exact-head CI and evidence artifact pass.

## Guardrails

- No hidden-state or oracle leakage into the learner or policy.
- No use of final evaluation outcomes to fit calibration, choose sensitivity ranges, or tune policies.
- Preserve failed experiments and negative results.
- No change to main and no merge of PR #131 or this increment without explicit user approval.
- No claim of general causal reasoning, real-world validation, broad transfer, or AGI.


## E2E-10.3 pilot evidence update — 2026-12-13

- Exact-head CI for commit `218539fd9cc36569e61c28d396ffde4cb988182f` passed the existing test suite, E2E-10 benchmark, E2E-10.2 held-out validation, and the initial E2E-10.3 experiment runner.
- Initial primary calibration set and final set each contained 600 cases and zero incorrect classifications. Isotonic fitting therefore learned a degenerate all-correct mapping. The apparent raw-to-calibrated Brier reduction is not valid evidence of calibrated confidence because calibration training labels lack both classes.
- The calibration implementation now reports class balance and marks this result unidentifiable; a dedicated test prevents a one-class calibration set from passing the calibration gate.
- MNAR sensitivity output covered all six world/condition cells. Under the declared ±0.5 pattern-mixture range, all pilot cases retained their conclusion; complete-case bias and arm-specific observation rates are retained in the artifact.
- The initial bounded Bayesian selector used 20 paired seeds, three candidate doses (-1, 0, +1), and 600 interventions per case. The equal-budget comparison passed its invariant; its preliminary effect-error difference favoured Bayesian selection by a small amount. Treat this as pilot evidence, not a general policy-superiority claim.
- Artifact from the earlier run included npm's informational preamble before JSON. The workflow now invokes the Node entry point directly so the next artifact is machine-readable JSON.

- Current calibration evaluation protocol therefore contains 1,200 cases per split (200 seeds × 3 worlds × 2 difficulty strata). The stress stratum is a separate declared difficulty slice; it does not alter historical E2E-10/E2E-10.2 simulator defaults or evidence.


## Expanded Bayesian comparison update — 2026-12-13

- Expanded the initial 20-seed pilot to 200 independent seed clusters (4001–4200), preserving the same three worlds, two missingness conditions, candidate doses and 600 interventions per case.
- Exact-head CI run #49077614316 passed, including all 24 unit/integration tests, existing benchmark and held-out checks, E2E-10.3 runner, and evidence retention.
- Across 1,200 cases per policy (720,000 interventions per policy), mean absolute effect error was 0.029482 for random and 0.028988 for Bayesian information gain.
- Paired seed-cluster error difference (random minus Bayesian) was +0.000494; 95% t interval [+0.000182, +0.000807], based on 200 clusters. This is a small but consistently positive advantage within the supplied finite hypothesis family; do not generalize beyond this task family.
- The full numerical results are retained in `RESULTS-E2E-10.3-PILOT.md` and the workflow artifact.
