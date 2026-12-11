# Self-Discovered Representation Experiment — Results

## Validation
- Full integrated workflow: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48872022477 — success.
- The workflow ran EHN-1, chess, prior world-model tests, and the 20-seed representation benchmark.
- 20 independent seeds; 700 training transitions and 250 held-out transitions per seed.
- Learner access: 16 sensor values, a three-channel action vector and the next 16 sensor values. The hidden three-dimensional state and sensor mixing matrix are not supplied to PCA or the predictive readout.

## Main finding: the representation was inferred correctly

The learner selected the number of PCA components using only training sensory observations and a 97% explained-variance threshold. It was not told the true latent dimension.

| Measurement | Result |
|---|---:|
| Input sensor channels | 16 |
| Components inferred | **3 in all 20 seeds** |
| Explained variance | 98.737% (95% CI 98.711%–98.763%) |
| PCA held-out reconstruction MSE | **0.00002951** |
| Matched random-projection reconstruction MSE | 0.00263655 |
| PCA predictive readout parameters | 112 |
| Raw-sensor predictive readout parameters | 320 |

The PCA representation's held-out reconstruction error was about 89 times lower than the matched-dimension random projection. It compressed the sensory representation from 16 dimensions to 3, a 65% reduction in predictive readout parameters.

## Next-observation prediction

Mean held-out error across 20 seeds (lower is better):

| Model | MAE | 95% confidence interval | RMSE |
|---|---:|---:|---:|
| Raw 16-sensor input | 0.0052848 | 0.0052472–0.0053224 | 0.0066362 |
| Unsupervised PCA (3 components) | **0.0052846** | 0.0052470–0.0053222 | **0.0066359** |
| Random projection (3 components) | 0.0127098 | 0.0114387–0.0139810 | 0.0171396 |

PCA and raw-input predictive errors are effectively tied; their confidence intervals overlap almost completely. The result is not that PCA predicts better than raw sensors. The important result is that it discovers a compact, useful representation and preserves predictive accuracy with substantially fewer readout parameters. The random projection control shows that arbitrary compression does not achieve the same result.

## Interpretation and limits

This is a positive result for the narrow capability of discovering low-dimensional statistical structure from sensory experience. It does NOT validate a new BRAIN-OS mathematical learning rule: batch PCA is a well-established conventional algorithm. The task was deliberately constructed with a linear mixture of three hidden variables, so PCA is an appropriate baseline and the result does not establish autonomous concept formation, causal discovery, temporal abstraction, or AGI.

The experiment does establish a useful next engineering target: replace batch PCA with a small incremental learner that discovers and updates its representation online, then test whether the representation survives sensor remapping, changing dynamics and new tasks without being retrained from scratch.

## Reproducibility
Every seed's component count, explained variance, reconstruction error, predictive MAE/RMSE and parameter count is emitted in the CI log. Preserve the negative EHN result separately; this experiment does not rehabilitate EHN-1.
