# E2E-10 — Hidden Variables and Partial Observations

## Objective
Test whether BRAIN-OS can learn a calibrated causal model when some causes are unobserved and observations are noisy or missing. This extends E2E-9 without changing its code or evidence.

## Hypothesis
A learner that combines observational evidence, targeted interventions, uncertainty tracking and abstention will distinguish an observable causal effect from a spurious association caused by a hidden common cause more reliably than an observation-only baseline.

## Synthetic worlds
Use balanced, seeded worlds with the same observable variable names X and Y:
1. DIRECT: X causes Y.
2. LATENT-CONFOUNDING: hidden U causes both X and Y; X does not cause Y.
3. HIDDEN-MEDIATION: X causes hidden H, which causes Y.

The learner is never shown U or H, their values, or the generating equations. It receives timestamped, noisy, sometimes-missing X/Y observations. A restricted intervention API may set X; it may not set hidden variables.

## Identifiability boundary
An X intervention can distinguish DIRECT/HIDDEN-MEDIATION (Y responds) from LATENT-CONFOUNDING (Y does not respond), under the declared synthetic assumptions. With only X/Y and interventions on X, DIRECT and HIDDEN-MEDIATION are not generally distinguishable. The correct output for that pair is an equivalence class / "causal effect supported; pathway unresolved", not a fabricated direct edge.

If interventions are unavailable or evidence is insufficient, the learner must return "undetermined" rather than convert correlation into causation.

## Comparators
- Observation-only learner (no interventions).
- Intervention-aware learner.
- Random-intervention policy with the same intervention budget.
- Oracle is used only by the benchmark evaluator, never exposed to the learner.

## Protocol
- Predeclare deterministic seeds, world balance, missingness/noise rates, intervention budget and thresholds in code/config before running the final benchmark.
- Split generated episodes into learning and held-out evaluation episodes; no held-out outcomes or labels enter learning.
- Include MCAR missingness as the primary condition and a separate stress condition with value-dependent missingness.
- Vary noise and missingness in a small declared grid; report every cell, not only the best.
- Use paired seeds across methods.
- Persist learner state and verify restart equivalence.
- Keep all negative/failed runs and configs.

## Proposed acceptance gates (freeze before final benchmark)
1. 5/5 or more automated unit/integration tests pass.
2. Interventional causal-effect classification balanced accuracy >= 0.90 on the primary condition.
3. Observation-only baseline does not receive credit for identifying causal direction from correlation alone; report its false-causal-positive rate.
4. Confounded-world false causal-effect rate <= 0.10 after the declared intervention budget.
5. On DIRECT vs HIDDEN-MEDIATION, learner reports pathway unresolved in >= 0.90 of trials unless additional identifying evidence is explicitly provided.
6. Abstention on deliberately insufficient-evidence trials >= 0.90, while coverage on adequately observed/intervened trials >= 0.80.
7. Held-out calibration: expected calibration error <= 0.10, with confidence intervals reported.
8. Restarted and uninterrupted learners produce equivalent predictions/state within a declared numeric tolerance.

These are proposed thresholds. They must be encoded and frozen before the final benchmark; if pilot evidence requires changes, document the reason and retain the original gate set as a failed/changed version.

## Scientific safeguards
- No hidden-world labels, equations, latent values or oracle outputs in learner inputs.
- No leakage between training and held-out episodes.
- Equal observation/intervention budgets across compared methods.
- Report per-world confusion matrices, abstention, calibration, confidence intervals and all seeds.
- Do not tune thresholds on held-out data.
- No AGI claim from this bounded synthetic benchmark.

## Limitations
This is a small, known-family synthetic causal-identification test. The candidate observable variables and intervention interface are supplied. It does not establish open-world latent-variable discovery, arbitrary nonlinear causal discovery, real-world robustness or general intelligence.
