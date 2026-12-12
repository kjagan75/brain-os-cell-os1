# Nonlinear Interaction Learning — Results

## Status
<badge>Validated</badge>

Integrated workflow #236 passed all 22 experiment/test steps, including the 20-seed nonlinear interaction benchmark: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48886598634

## Protocol
- Train the 32-parameter additive model on 1,600 no-op/isolated-action transitions.
- Freeze that model.
- Learn a separate 12-parameter pairwise residual head from 40 joint outcomes involving actions 0 and 1.
- Evaluate pair, triple and isolated-action streams on held-out data at checkpoints.
- 20 seeds; evaluation data is never used for learning.

## Results (20 seeds; mean MAE, 95% CI)

| Adaptation observations | Pair MAE | Triple MAE | Single-action MAE | Additive pair baseline |
|---:|---:|---:|---:|---:|
| 5 | 0.02925 (0.02746–0.03103) | 0.03315 (0.03165–0.03464) | 0.01149 (0.01089–0.01209) | 0.04368 (0.04283–0.04453) |
| 10 | 0.02627 (0.02527–0.02727) | 0.03047 (0.02964–0.03131) | 0.01149 (0.01089–0.01209) | 0.04368 (0.04283–0.04453) |
| 20 | 0.02589 (0.02481–0.02697) | 0.03010 (0.02922–0.03097) | 0.01149 (0.01089–0.01209) | 0.04368 (0.04283–0.04453) |
| 40 | 0.02657 (0.02466–0.02848) | 0.03053 (0.02909–0.03198) | 0.01149 (0.01089–0.01209) | 0.04368 (0.04283–0.04453) |

True interaction coefficient: 0.11. Estimated coefficient mean at checkpoints:
- 5: 0.07941 (95% CI 0.07164–0.08717)
- 10: 0.09797 (0.09250–0.10344)
- 20: 0.10743 (0.10159–0.11327)
- 40: 0.11400 (0.10661–0.12139)

The learner improves pair prediction over the frozen additive baseline after only five joint examples, and the estimated interaction approaches the true coefficient by 20 examples. Triple prediction also improves because the learned pair interaction is present within the three-action combination. Single-action prediction remains unchanged, as the residual pair features are zero for isolated actions.

## Resource footprint
- Frozen additive base: 32 parameters.
- Interaction residual head: 12 parameters.
- Total: 44 scalar parameters.
- Retained observation rows: 0.
- Interaction updates: 40.

## Interpretation
This is a positive, compact online-learning result: a small residual learner can capture a missing nonlinear action relationship from limited consequences while preserving the original additive model's isolated-action predictions.

It does **not** show autonomous invention of interaction features. The pairwise feature family is supplied by the experiment design, and the world is fully observed, synthetic and contains one selected interaction. This is not general nonlinear causal discovery or AGI.

## Next
Proceed to the small end-to-end environment: observe, retrieve compact memory, predict candidate action outcomes, act toward a goal, compare outcome with prediction, update learned parameters, and persist/reload knowledge through SQLite. Use the validated additive and interaction learners as components; do not build another isolated benchmark unless it directly supports that vertical slice.
