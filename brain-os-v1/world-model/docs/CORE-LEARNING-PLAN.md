# BRAIN-OS Core Learning Model — Agile Plan

**Status:** Active; first isolated representation-discovery implementation and 20-seed validation completed.  
**Branch:** `brain-os-core-learning-model-v0-1`  
**Current stage:** CLM-0.2 prototype validated technically; scientific follow-up required before integration.

## Direction

Unify the strongest existing BRAIN-OS learning capabilities into one small, domain-neutral end-to-end architecture. Preserve the existing world-model experiments, EHN work, general cognitive engine, E004 memory/retrieval, task engine, and Qwen provider boundary. Do not rebuild these components or create a competing production memory store.

## Evidence already available

| Capability | Existing evidence | Decision |
|---|---|---|
| End-to-end learn/predict/act | Scalar agent; 252 updates and SQLite restart equality; workflow #268 | Preserve as working vertical-slice baseline |
| Additive composition | Held-out pair/triple action combinations; 20 seeds | Preserve validated baseline |
| Nonlinear residual learning | Pairwise interaction learned from joint outcomes; 20 seeds | Preserve as narrow interaction baseline |
| Representation compression | Streaming covariance/PCA; fixed-size statistics | Preserve as conventional representation baseline |
| Context-indexed memory | Reuse observed, but duplicate creation and selection errors remain | Experimental; do not adopt as final |
| EHN dynamic prediction | Underperformed linear and stateless controls in tested world | Keep separate; no dependency in core learner |
| CLM feature discovery | 20 seeds; held-out MAE 0.14545 vs linear 0.32189; outperformed random, shuffled and action-blind controls; SQLite restart passed | Promising bounded feature/relationship learning; partial result, not yet integrated |

## Stages

### CLM-0.1 — Mathematical model and architecture alignment
- [x] Inspect existing world-model code, protocols, results, and end-to-end SQLite agent.
- [x] Identify overlap and gaps; avoid duplicating existing learners.
- [x] Draft the Core Learning Model v0.1 mathematical specification.
- [x] Define and implement an isolated representation-discovery test protocol.
- [ ] Complete adapter-level alignment with the V0.3 cognitive engine, E004.1P/E004.2B memory/retrieval, and task-engine contracts.
- [ ] Resolve the protocol gap: explicitly pre-register the null-world false-feature-selection tolerance.

### CLM-0.2 — Multi-variable end-to-end environment and representation discovery
- [x] Create a hidden two-factor, eight-sensor environment with two action channels.
- [x] Implement a 64-feature generic candidate grammar and online outcome-informed selection, capped at 16 features.
- [x] Keep only sufficient statistics in the active learner; retain zero raw observation rows.
- [x] Add SQLite model persistence, exact restart prediction restoration, and continued learning after restart.
- [x] Compare against linear, random-feature, shuffled-outcome, and action-blind controls over 20 seeds.
- [x] Demonstrate held-out prediction improvement on new state/action combinations.
- [ ] Improve complexity control: the selector saturated its 16-feature budget in every interaction seed.
- [ ] Demonstrate recovery of the explicit action-pair term; it was selected in 0/20 seeds.
- [ ] Add resource accounting and a distinct calibration stream.

### CLM-0.3 — Retention and changed-environment transfer
- [x] Test transfer to new state values and joint-action combinations under the same hidden sensor mapping.
- [ ] Test changed sensor mappings and changed dynamics without held-out leakage.
- [ ] Measure old-environment retention after adaptation.

### CLM-0.4 — BRAIN-OS memory and cognitive-engine integration
- [ ] Integrate predictive state through the existing persistence adapter and E004.1P SQLite knowledge store.
- [ ] Reuse E004.2B associative retrieval and provenance-bearing knowledge records.
- [ ] Connect the learner to the existing general cognitive cycle and task engine through explicit contracts.
- [ ] Preserve authorization, evaluator, recovery, and task-completion boundaries.
- [ ] Keep Qwen optional and outside the learning/prediction/action loop.

### CLM-0.5 — Real-world knowledge task
Use a small, evidence-backed knowledge task (including the planned Thirukkural Tamil-to-English example) only after the core learning and memory contracts work. Reuse shared BRAIN-OS knowledge acquisition, provenance, review, and retrieval. Do not build a separate translation engine or claim translation quality without held-out evaluation.

## Validation rules

- Every prediction is recorded or scored before its outcome is revealed.
- Separate development, calibration, and held-out evaluation streams.
- Freeze model and thresholds before held-out evaluation.
- Use seeded repeated runs and report paired comparisons, confidence intervals, parameter count, memory use, and CPU time.
- Compare against simple baselines and ablations; a more complex model must earn its complexity.
- Test restart equality and continuation without replaying bootstrap observations.
- Preserve negative and neutral results; do not tune against held-out results.
- Technical CI success is not scientific acceptance.

## Scope and governance

- EHN-1 remains frozen; EHN-3 remains a separate experimental track.
- Preserve all historical code, plans, and result documents.
- Do not modify `main`, merge branches, approve PRs, or promote an experiment without explicit user approval.
- The current implementation is isolated on this branch. No EHN, V0.3 cognitive-engine, E004, or task-engine integration has been performed.
