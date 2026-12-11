# Causal Composition Learning — Test Protocol

## Question
Can a small online learner infer action effects from isolated randomized interventions, then predict the consequences of combinations of those actions that never appeared during training?

## World
- Four directly observed state variables and three action channels.
- The transition is a fixed additive state/action relationship with a small observation/process noise term.
- The learner is not given the transition coefficients, action-effect matrix, sparsity pattern or causal-link labels.
- Training actions are randomized no-op or single-channel interventions. At most one action channel is active in any training transition.
- Evaluation uses fresh simultaneous two-action and three-action combinations; no such combination occurs during training.

## Learners and controls
1. **Additive online learner:** one normalized-LMS multi-output linear predictor using current state and action values.
2. **Action-blind control:** same state learner, but action inputs are omitted.
3. **Shuffled-action control:** same predictor, but action channels are cyclically permuted during training and restored at evaluation.

All learners receive the same training transitions. The additive learner updates once per row and retains model parameters only; it stores no observation rows.

## Protocol
- 20 independent seeds.
- 1,600 training transitions per seed.
- 300 held-out pair-combination transitions and 300 held-out triple-combination transitions per seed.
- Training is online; test predictions are evaluated before any target is used.
- Compare MAE/RMSE on unseen combinations, action-effect coefficient error, parameter count and retained-row count.
- CI tests run a smaller five-seed smoke benchmark; the workflow runs the full 20-seed benchmark.

## Pass criteria
- Additive learner beats both action-blind and shuffled-action controls on pair and triple combinations.
- It uses 32 scalar parameters and retains zero observation rows.
- Results are reported with across-seed 95% confidence intervals.

## Scientific boundaries
This is a deliberately simple additive environment. It tests whether learned effects of isolated randomized interventions compose to predict unseen combinations. The predictor's linear factorization is supplied by its model class; this is not autonomous causal-graph discovery, nonlinear causal reasoning, real-world intervention understanding or AGI.
