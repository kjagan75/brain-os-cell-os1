# Representation Discovery — Agile Plan

## Status
- [x] Define a raw sensory world with hidden low-dimensional dynamics, independent action channels and mixed noisy channels.
- [x] Ensure the learner sees only sensory observations, actions and next observations.
- [x] Implement unsupervised PCA with data-driven component-count selection.
- [x] Add matched-dimension random-projection control.
- [x] Add raw-sensor predictive baseline.
- [x] Add tests for dimension discovery, reconstruction and end-to-end readout.
- [x] Run 20 independent seeds and record confidence intervals.
- [x] Confirm that the inferred dimension is 3/3 in all 20 seeds and that PCA preserves prediction with 65% fewer readout parameters.
- [ ] Replace batch PCA with incremental/online representation learning.
- [ ] Test representation stability under sensor remapping, changing dynamics and transfer to a second task.

## Current conclusion
A conventional unsupervised learner can recover the compact structure in this controlled world. PCA discovered three components from 16 noisy sensor channels, retained 98.737% of training variance, reconstructed held-out inputs about 89 times better than a matched random projection, and matched raw-input predictive accuracy with 112 rather than 320 readout parameters.

This is evidence that the experiment can detect self-discovered representations. It is not evidence that BRAIN-OS has a novel representation-learning algorithm. See RESULTS-REPRESENTATION.md.

## Next vertical slice
Implement an incremental, CPU-only representation learner that updates from each sensory observation without batch access to the full dataset. Keep the 16-channel raw input, 3-channel action and held-out splits. Compare incremental PCA against batch PCA, raw input and random projection. Add sensor-remapping and changed-dynamics tests. No hidden latent labels or LLM assistance in the learning loop.

Keep prior EHN/world-model experiments unchanged and unmerged.
