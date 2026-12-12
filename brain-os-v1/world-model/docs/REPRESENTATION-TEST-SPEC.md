# Self-Discovered Representation Experiment

## Question
Can a small learner infer useful internal variables from raw sensory experience without being told the hidden state, sensor mixing matrix, or intrinsic dimension?

## Environment
A deterministic seeded world has three latent dynamical variables. They are mixed into 16 noisy sensor channels through an unknown-to-the-learner fixed mixing matrix. The learner receives only 16 current sensor values, a three-channel action vector, and 16 next sensor values. Latent states and the mixing matrix are retained only by the simulator/evaluator; no learner or representation-fitting function receives them.

## Learners
1. Raw-sensor linear predictor: no compression or representation discovery.
2. Unsupervised PCA representation plus a linear readout: PCA is fitted only to training sensor observations. The number of components is inferred by a 97% explained-variance rule, capped at eight; the learner is not told that the world has three latent variables.
3. Random projection plus the same linear readout: control for dimensionality reduction without discovering structure.

The PCA stage sees current sensor observations only. It receives no next-state labels, actions, hidden states, or sensor mixing matrix. The supervised readout receives only the learned PCA coordinates, action and next sensor observation.

## Measurements
- Inferred component count and explained variance.
- Held-out sensor reconstruction MSE versus a matched-dimension random projection.
- Held-out next-sensor MAE/RMSE.
- Parameter count and per-seed results across 20 independent seeds with 95% confidence intervals.

## Restrictions
No LLM, pretrained model, hidden state labels, oracle mixing matrix, or future observations enter the learner. The oracle latent variables are used only inside the environment generator and not by the model. The representation is discovered from covariance structure, not supplied by the experiment.

## Scientific boundary
This tests whether unsupervised statistical structure discovery can recover a compact representation in a deliberately low-dimensional linear-mixture world. PCA is a conventional method, not a new BRAIN-OS invention. A positive result would establish a baseline capability and justify testing more adaptive, temporal, causal representations. It would not establish AGI or general autonomous concept formation.
