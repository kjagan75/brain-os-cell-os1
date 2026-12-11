# BRAIN-OS World-Model Test Plan

## Current status
- [x] Define a hidden nonlinear dynamical environment.
- [x] Define train/held-out/intervention/regime-switch requirements.
- [x] Define strong baselines and scientific pass criteria.
- [ ] Implement seeded world generator and dataset separation.
- [ ] Implement persistence, linear and nonlinear online baselines.
- [ ] Implement EHN-1-driven predictor.
- [ ] Implement stateless neuron ablation.
- [ ] Add deterministic tests and CPU resource measurements.
- [ ] Run 20-seed end-to-end benchmark.
- [ ] Record results and decide whether the mathematical model adds value.

## Working rule
Build one complete end-to-end vertical slice. Keep the environment small, deterministic, explainable, and CPU-only. Keep old EHN-1 and chess experiments unchanged as historical evidence. No LLM is used in the learning or prediction loop.
