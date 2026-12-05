# E002.18 — Selective Experiment Acquisition

Each cell maintains private context-specific estimates. It considers experiments only when an observation has a plausible chance of changing its current best action.

## Policies
- `random`: random action selection.
- `fixed_exploration`: fixed-rate exploration.
- `ucb`: upper-confidence-bound control.
- `selective_acquisition`: Monte Carlo estimate of the value of sampling an alternative, multiplied by a discounted remaining decision horizon, less the immediate reward opportunity cost and a small information cost.
- `selective_no_opportunity_cost`: ablation that removes the immediate opportunity-cost penalty.

## Diagnostics
The benchmark records acquisition rate, candidate evaluations, and how often a new observation changes the estimated best action (including the destination action). Every policy receives the same number of decision opportunities and uses paired seeds.

## Environments
- `stationary`: recurring stable contexts.
- `context_shift`: one recurring context changes after its first visit.
- `high_noise`: higher observation noise.

## Run
```bash
npm --prefix e00218 test
npm --prefix e00218 start
```

This is a synthetic contextual decision experiment. Its acquisition-value calculation is a Monte Carlo heuristic, not an exact general solution to expected value of sample information. It is not evidence of consciousness or biological equivalence.
