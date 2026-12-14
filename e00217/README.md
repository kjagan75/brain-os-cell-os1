# E002.17 — Value-of-Information Learning

Each cell estimates whether another observation is worth acquiring before acting. It evaluates candidate observations by their expected improvement to the best decision, rather than simply choosing the least-known action.

## Policies
- `random`: random actions.
- `fixed_exploration`: fixed-rate exploration baseline.
- `ucb`: upper-confidence-bound selection.
- `value_of_information`: choose the observation with the highest estimated decision value.
- `cost_aware_voi`: account for action acquisition cost.
- `thresholded_voi`: stop information acquisition when estimated value is below a threshold.

The expected value is approximated by Monte Carlo samples from a Gaussian posterior predictive model. Each cell has private context-specific estimates and a finite energy budget. The benchmark uses paired seeds across stationary, context-shift and high-noise environments.

## Run
```bash
npm --prefix e00217 test
npm --prefix e00217 start
```

This is a synthetic decision-learning experiment, not evidence of consciousness or biological equivalence.
