# BRAIN-OS E2E-7 — Nonlinear Mechanism Discovery

## Objective
Test whether BRAIN-OS can infer an unknown nonlinear transition mechanism from observations and interventions, rather than being given the generator coefficients or the active mechanism terms.

## Scope and scientific boundary
- A small two-variable, directly observed, continuous environment.
- The learner receives only current observation, chosen intervention, and next observation.
- The evaluator alone knows the hidden generator and uses it only for scoring.
- A generic polynomial candidate dictionary is supplied (constant, linear, square, interaction, and action-interaction terms). The active terms and their coefficients are not supplied.
- Sparse mechanism selection is performed from learned coefficients; this is discovery within a declared candidate family, not unconstrained invention of arbitrary mathematics.
- No LLM is used in learning, prediction, action selection, or scoring.

## Method
1. Generate a nonlinear world with hidden coefficients and additive observation noise.
2. Fit an online multi-output recursive-least-squares model over a generic polynomial feature dictionary.
3. Select interventions using one-step posterior information gain, with a minimum action-coverage phase.
4. Compare against a linear-only learner and a random-intervention control under equal observation budgets.
5. Score held-out next-state prediction and active-term recovery. Keep per-seed outcomes.
6. Include a mechanism-shift phase: change selected generator coefficients, adapt online using new observations, and compare warm-start adaptation with a fresh learner.

## Protocol
- 20 independent seeds.
- Fixed training and held-out data generated from independent seeded streams.
- 3 permitted interventions: -1, 0, +1.
- Equal transition budgets; no hidden generator parameters enter learner code.
- Report mean and per-seed held-out MAE, active-term precision/recall/F1, intervention counts, and shift-adaptation error.
- Unit tests verify observation-only inputs, feature construction, posterior updates, intervention selection, sparse support recovery, and persistence/restart if included.

## Predeclared acceptance gates
1. Nonlinear learner mean held-out MAE is at least 20% lower than the linear-only control.
2. Mean active-mechanism F1 is at least 0.75.
3. Information-gain selector mean held-out MAE beats random intervention under the same learner and budget.
4. Warm-start adaptation reaches lower post-shift error than a fresh learner at the same adaptation budget.
5. All unit tests pass and all 20 seed records are retained.

## Controls and safeguards
- E2E-4, E2E-5, and E2E-6 remain unchanged and serve as prior baselines.
- The linear-only control uses the same observations and online learner family but omits nonlinear terms.
- The random-intervention control uses the same nonlinear learner and budget.
- Held-out data is never used for training or action selection.
- The evaluator's hidden coefficients are isolated to benchmark scoring.
- Any failed gate is reported as a failed result; thresholds are not adjusted after seeing results.

## Limitations
A positive result would demonstrate nonlinear mechanism recovery only in this small, directly observed world and within the supplied polynomial candidate family. It would not establish open-ended causal discovery, arbitrary representation invention, robust transfer across unrelated domains, or AGI. CPU/RAM profiling and broader sensor-mapping transfer are deferred until this bounded end-to-end test is validated.
