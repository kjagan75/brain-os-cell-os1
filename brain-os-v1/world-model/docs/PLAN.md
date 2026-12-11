# BRAIN-OS World-Model Test Plan

## Current status
- [x] Define hidden nonlinear dynamical environment and separate seeded splits.
- [x] Implement persistence, online linear and polynomial baselines.
- [x] Connect EHN-1 HybridNeuron dynamics and local PlasticSynapse learning to the prediction path.
- [x] Add matched stateless EHN association ablation.
- [x] Add learning and architecture tests.
- [x] Run 20 independent seeds with per-seed MAE/RMSE, confidence intervals and resource measurements.
- [x] Record and interpret the benchmark results.
- [ ] Design a separate representation-learning experiment; the current 7×7 tile encoding is hand-designed and fixed.

## Outcome
The 20-seed test passed technically but failed the predeclared EHN-advantage criterion. Online linear learning was best on held-out, intervention and regime-switch prediction. Dynamic EHN-1 was worse than its stateless ablation and did not close the gap after regime-switch adaptation. See RESULTS.md for measured values and confidence intervals.

## Scientific boundary
This experiment demonstrates only a small, CPU-only, experience-updated associative predictor under a supplied fixed representation. It does not show autonomous representation discovery, broad generalisation, biological equivalence or AGI.

## Working rule
Preserve negative results. Do not tune against held-out results and reuse them as independent evidence. Keep historical EHN-1 and chess experiments unchanged. No LLM is used in the learning or prediction loop. Do not merge to main without explicit approval.
