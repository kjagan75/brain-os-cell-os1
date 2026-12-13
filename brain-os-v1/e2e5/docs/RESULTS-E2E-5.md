# E2E-5 Results

## Final validated run
- Workflow run: [49039766202](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49039766202)
- Validated head commit: `705b16dddee37358ea0396f429284f4bbe7dc539`
- Automated tests: 4 passed, 0 failed.
- 20-seed benchmark: completed; all declared acceptance gates passed.
- Evidence artifact: [brain-os-e2e5-results](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49039766202/artifacts/16644875883)

## Aggregate results
| Measure | Result |
|---|---:|
| Active intervention causal-coefficient RMSE | 0.01004 |
| Random-intervention causal-coefficient RMSE | 0.00859 |
| Passive-observation causal-coefficient RMSE | 0.44296 |
| Mean minimum count across nine active interventions | 66 |
| Transfer warm-start held-out MAE | 0.05454 |
| Transfer cold-start held-out MAE | 0.15811 |

## Interpretation
- Active intervention scheduling substantially outperformed passive observation for identifying the supplied linear causal coefficients; it won on all 20 seeds.
- Every one of the nine permitted interventions was sampled at least 50 times on every seed.
- Warm-start transfer beat a fresh learner on all 20 seeds after the same 60 adaptation transitions.
- **Important limitation:** active scheduling did not beat the random-intervention comparator on average (0.01004 versus 0.00859); it won on only 6 of 20 seeds. The current least-tested-action policy therefore demonstrates a benefit over passive observation, not superior experiment efficiency over random exploration. Improving experiment selection using estimated information gain is a logical next research increment.
- This remains a small, directly observed, linear structural-world experiment. It does not establish general causal discovery, broad transfer, or AGI.

## Retained negative result
The initial five-action single-axis design failed coefficient recovery and performed worse than random nine-action interventions. The experiment set was expanded to all nine actions and tie-breaking randomized. This first failure remains in the GitHub Actions history.
