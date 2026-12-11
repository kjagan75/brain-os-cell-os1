# Incremental Representation Learning — Test Protocol

## Hypothesis
A small CPU-only learner can discover a compact sensory subspace from a single sequential pass, without batch covariance, latent labels, a supplied mixing matrix, an LLM or held-out data.

## Method
Incremental PCA uses an online mean and sequential Oja-style updates with orthogonalized components. It sees only each training row's current sensor vector `x`. The representation is frozen after one pass. A linear readout is then fitted on training `(x, action, next-sensor)` transitions using the frozen representation. This separation avoids training a readout against a moving coordinate system.

## Controls
- Raw 16-sensor linear readout.
- Batch PCA plus linear readout (reference upper baseline).
- Incremental Oja representation plus linear readout.
- Matched-dimension random projection plus linear readout.

All models use the same training transitions and held-out transitions. The incremental representation receives no `u`, `y`, `zNext`, hidden-state labels, mixing matrix or test data.

## Measurements
Inferred component count, explained energy, held-out reconstruction MSE, next-sensor MAE/RMSE, readout parameter count, and per-seed results across 20 independent seeds with 95% confidence intervals.

## Important limitation
The Oja update is a conventional online subspace-learning baseline, not a novel BRAIN-OS learning rule. The world is intentionally a low-dimensional linear mixture. Success establishes only online subspace discovery in this controlled environment, not autonomous concepts, causal models or AGI.
