# Representation Discovery — Agile Plan

- [x] Define a raw sensory world with hidden low-dimensional dynamics, independent action channels and mixed noisy channels.
- [x] Ensure the learner sees only sensory observations, actions and next observations.
- [x] Implement unsupervised PCA with data-driven component-count selection.
- [x] Add matched-dimension random-projection control.
- [x] Add raw-sensor predictive baseline.
- [x] Add tests for dimension discovery, reconstruction and end-to-end readout.
- [ ] Run 20-seed benchmark and inspect all results.
- [ ] Compare representation quality and predictive value; record negative results too.
- [ ] If PCA helps, replace batch PCA with incremental/online representation learning as the next vertical slice.

This is a scientific baseline for self-discovered representations, not yet a new BRAIN-OS learning algorithm. Keep the existing EHN/world-model work unchanged and unmerged.
