# BRAIN-OS E2E-8 — Coupled Causal Discovery and Change Localisation

## Objective
Test whether BRAIN-OS can learn a small coupled causal system from observations and interventions, identify one changed relationship, preserve unaffected relationships, and adapt using targeted evidence.

## World
Three observed variables A, B, C. Before change:
- B = 0.7 A + exogenous B intervention + noise
- C = 0.2 A + 0.8 B + noise
After change, only the B -> C coefficient changes from +0.8 to -0.5.
The agent receives only observed (A, B, C) and its chosen interventions. Ground-truth coefficients are evaluator-only.

## Agent
- Fit B from A and C from (A, B) using ordinary least squares.
- Record pre-change relationship estimates.
- Detect candidate relationship changes from coefficient deltas after the shift.
- Choose targeted interventions that vary B while holding A at zero to isolate B -> C.
- Preserve the unaffected A -> B and A -> C estimates; update only the changed B -> C relationship.

## Comparators
1. Selective update: preserve unaffected relationships and estimate the changed edge from targeted probes.
2. Global reset: discard all coefficients and estimate the full C relationship using the same targeted post-shift observations.
3. No-adaptation: retain the old model.

## Predeclared gates
1. Pre-change A -> B coefficient error < 0.02 and held-out C MAE < 0.02. (B has an exogenous disturbance, so predicting its raw value from A alone is not a valid accuracy metric.)
2. Changed edge B -> C is localised correctly in at least 18/20 seeded trials.
3. Selective post-change held-out MAE for C < 0.03.
4. Selective C MAE is at least 50% lower than global-reset C MAE.
5. Unchanged A -> B and A -> C coefficient drift under selective update is exactly zero (within 1e-12).
6. All tests pass and complete per-seed evidence is retained.

## Controls
- 20 deterministic seeds; identical post-change intervention budget for compared strategies.
- Held-out evaluation inputs are not used for fitting.
- The evaluator's true coefficients are not passed to the learner.
- The finite three-variable world is intentionally specified; this tests relationship learning/localisation, not arbitrary graph discovery.
- Thresholds are fixed before benchmark execution. Failed gates remain visible.

## Limitations
Synthetic, small, linear, three-variable causal system. The candidate variable set is given. This does not establish open-ended causal discovery, nonlinear causal reasoning, broad transfer, real-world robustness, or AGI.
