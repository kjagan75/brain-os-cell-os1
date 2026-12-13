# BRAIN-OS E2E-6 — Information-Gain-Driven Experiment Selection
## Objective
Replace E2E-5's least-tested action heuristic with a selector that chooses the permitted intervention expected to reduce model uncertainty most.
## Method
- Use recursive least squares (RLS) with a Gaussian linear posterior covariance matrix.
- For each currently available intervention, calculate one-step expected information gain: `log(1 + phi^T P phi / observation_noise_variance)`.
- First establish a small coverage floor of five observations per permitted intervention (45 transitions total), preventing premature lock-in before the posterior has seen the complete action set.\n- After the coverage floor, choose the action with the highest information-gain score; resolve ties with a deterministic seeded pseudo-random choice.
- Update the coefficient estimates and posterior covariance from the resulting observed transition.
- Compare against E2E-5's least-tested scheduler and uniform random interventions using the same RLS learner and equal 50/100/200/400/600 observation budgets.
## Protocol
20 independent seeds. Each policy gets 600 transitions in a separately seeded copy of the same structural world. Report coefficient RMSE at each budget, per-seed wins, intervention coverage and posterior variance.
## Acceptance gates
1. Mean 600-transition coefficient RMSE beats the least-tested baseline.
2. Mean 600-transition coefficient RMSE beats random intervention.
3. Information-gain selector wins against each baseline on at least 15 of 20 seeds.
4. Tests confirm observation-only learner inputs, correct maximum-information action selection, posterior uncertainty reduction, coefficient recovery and benchmark results.
## Controls and safeguards
- Same model family, prior and update rule for all three policies.
- Equal transition budgets; no hidden transition coefficients supplied to the learner.
- Evaluator uses known generator coefficients only to score recovery.
- E2E-4 and E2E-5 remain unchanged.
## Limitations
This is Bayesian linear experimental design in a small known-family world, not general autonomous scientific discovery. The action set, model family and observation-noise variance are supplied. A positive result does not establish general causal discovery or AGI.