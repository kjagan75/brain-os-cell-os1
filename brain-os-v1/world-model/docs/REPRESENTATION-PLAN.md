# Representation Discovery — Agile Plan

## Status
- [x] Define raw sensory world with hidden low-dimensional dynamics and mixed noisy channels.
- [x] Ensure learners see only sensory observations, actions and next observations.
- [x] Implement batch PCA, random-projection control and raw-sensor baseline.
- [x] Add tests and 20-seed batch benchmark with confidence intervals.
- [x] Confirm batch PCA infers 3 components in all 20 seeds and preserves prediction with 65% fewer readout parameters.
- [x] Implement a single-pass incremental Oja subspace learner with an online mean and no batch covariance.
- [ ] Validate incremental learner dimension discovery, reconstruction and end-to-end prediction in CI.
- [ ] Compare online adaptation after sensor remapping and changed dynamics.
- [ ] Test transfer to a second task and measure retention/forgetting.

## Existing conclusion
Batch PCA discovered three components from 16 noisy sensor channels, retained 98.737% of training variance, reconstructed held-out inputs about 89 times better than a matched-dimension random projection, and matched raw-input predictive accuracy with 112 rather than 320 readout parameters. It remains a conventional baseline, not a novel BRAIN-OS algorithm.

## Current increment
Incremental Oja PCA now updates its mean and subspace one observation at a time. It uses no batch covariance, hidden state, mixing matrix, action, next-state label or held-out data during representation learning. Once the representation is frozen after one sequential pass, a linear readout is fitted from the training transitions. The integrated workflow now runs this benchmark beside batch PCA, raw input and matched random projection.

## Next
Only after the online baseline passes, add explicit sensor remapping, changed dynamics, second-task transfer and retention measurements. Preserve all prior EHN negative findings. Keep PR draft and unmerged; do not modify main.
