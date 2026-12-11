# Causal Composition Learning — Results

## Validation
- Integrated workflow: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48885039851
- Run 215 completed successfully; all 21 workflow steps passed, including world-model tests and the full 20-seed causal-composition benchmark.
- 20 independent seeds; 1,600 training transitions per seed.
- 300 held-out pair-combination transitions and 300 held-out triple-combination transitions per seed.
- Training contained only no-op and isolated single-action interventions. No simultaneous action combinations occurred during training.

## Held-out composition prediction

| Unseen action combination | Additive learner MAE (95% CI) | Action-blind MAE | Shuffled-action MAE |
|---|---:|---:|---:|
| Two simultaneous actions | **0.01681** (0.01626–0.01736) | 0.16731 (0.16586–0.16875) | 0.22400 (0.22246–0.22555) |
| Three simultaneous actions | **0.02105** (0.02049–0.02162) | 0.19491 (0.19281–0.19700) | 0.28120 (0.27862–0.28378) |

The additive learner reduced MAE by about 90% versus the action-blind control on both pair and triple combinations. It also substantially outperformed the action-channel-shuffled control. These were unseen combinations, not unseen individual actions.

## Relationship recovery and resource use
- Mean absolute error in the learned action-effect coefficients: **0.001872** (95% CI 0.001601–0.002143).
- 1,600 online updates per seed.
- 32 scalar model parameters.
- 0 retained observation rows; no replay.
- The model recovered the nonzero and near-zero action-effect pattern in this deliberately additive world.

## Interpretation
This is a positive result for compositional action-effect prediction: from isolated randomized interventions, the learner estimated the individual action effects and combined them to predict simultaneous action combinations that were absent from training. The action-blind and shuffled-action controls show that the result depends on correctly associating actions with their consequences.

## Limitations
- The environment is deliberately additive and low-dimensional; this tests compositional action-effect learning, not general causal discovery.
- The model class is supplied as a linear state/action predictor; it does not autonomously invent the factorization or causal graph.
- Actions are randomized interventions in a fully observed synthetic environment; real-world confounding, partial observability, nonlinear interactions and delayed effects are not addressed.
- Held-out evaluation observations are not used for learning.

## Decision
Accept this increment as a validated baseline and move to a harder test: add a small nonlinear interaction between selected actions, keep those joint interactions absent during training, and test whether the system detects when simple additive composition is insufficient. Preserve this positive baseline unchanged.
