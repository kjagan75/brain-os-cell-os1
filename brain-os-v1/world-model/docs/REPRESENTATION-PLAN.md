# Representation Discovery — Agile Plan

## Status
- [x] Define raw sensory world with hidden low-dimensional dynamics and mixed noisy channels.
- [x] Ensure learners see only sensory observations, actions and next observations.
- [x] Implement batch PCA, random-projection control and raw-sensor baseline.
- [x] Add tests and 20-seed batch benchmark with confidence intervals.
- [x] Confirm batch PCA infers 3 components in all 20 seeds and preserves prediction with 65% fewer readout parameters.
- [x] Implement single-pass incremental covariance PCA using online mean/covariance sufficient statistics; no observation dataset is retained.
- [x] Validate incremental learner dimension discovery, reconstruction and end-to-end prediction in the integrated 20-seed CI run.
- [ ] Compare online adaptation after sensor remapping and changed dynamics.
- [ ] Test transfer to a second task and measure retention/forgetting.

## Existing conclusion
Batch PCA discovered three components from 16 noisy sensor channels, retained 98.737% of training variance, reconstructed held-out inputs about 89 times better than a matched-dimension random projection, and matched raw-input predictive accuracy with 112 rather than 320 readout parameters. It remains a conventional baseline, not a novel BRAIN-OS algorithm.

## Current increment
Incremental covariance PCA now updates its mean and covariance sufficient statistics one observation at a time. It retains only fixed-size statistics, not the observation dataset, and receives no hidden state, mixing matrix, action, next-state label or held-out data during representation learning. A small eigensolver derives the basis after the stream ends. Once frozen, a linear readout is fitted from the training transitions. The integrated workflow runs this benchmark beside batch PCA, raw input and matched random projection.

## Validated incremental result
The 20-seed streaming-covariance PCA benchmark passed in CI (run 48873618769). It selected 3 components in all 20 seeds, retained 98.7373% variance and matched batch PCA/raw-input prediction, with 112 versus 320 readout parameters. See RESULTS-INCREMENTAL-REPRESENTATION.md. The basis is materialized at stream end; per-observation basis updates and adaptation under sensor remapping remain untested.

## Next
Add explicit sensor remapping, changed dynamics, second-task transfer and retention measurements. Preserve all prior EHN negative findings. Keep PR draft and unmerged; do not modify main.
