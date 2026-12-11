# BRAIN-OS World-Model Test Plan

## Current status
- [x] Define a hidden nonlinear dynamical environment.
- [x] Define train/held-out/intervention/regime-switch requirements.
- [x] Define strong baselines and scientific pass criteria.
- [x] Implement seeded world generator and dataset separation.
- [x] Implement persistence, linear and nonlinear online baselines.
- [ ] Implement EHN-1-driven predictor.
- [ ] Implement stateless neuron ablation.
- [x] Add deterministic environment/baseline tests and CPU-only CI execution.
- [ ] Run 20-seed end-to-end benchmark across all model variants.
- [x] Record initial baseline results and identify next model implementation step.

## Current evidence
The first CI run passed the environment and baseline tests. One deterministic seed was used for the scaffold run; this is a smoke test, not the final statistical benchmark. The polynomial feature baseline did not beat the linear online learner on this run. See RESULTS.md.

## Next implementation increment
Implement D and E from WORLD-MODEL-TEST-SPEC.md. The EHN-1 model must contribute to the actual prediction path, and the ablation must differ only in the neuron dynamics/plasticity being tested. Do not claim a result until the full 20-seed evaluation is complete.

## Working rule
Build one complete end-to-end vertical slice. Keep the environment small, deterministic, explainable, and CPU-only. Keep old EHN-1 and chess experiments unchanged as historical evidence. No LLM is used in the learning or prediction loop.
