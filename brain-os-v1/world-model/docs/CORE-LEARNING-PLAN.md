# BRAIN-OS Core Learning Model — Agile Plan

**Status:** Active specification/review workstream.  
**Branch:** `brain-os-core-learning-model-v0-1`  
**Current stage:** Mathematical model proposal; implementation has not started.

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

## Stages

### CLM-0.1 — Mathematical model and architecture alignment
- [x] Inspect existing world-model code, protocols, results, and end-to-end SQLite agent.
- [x] Identify overlap and gaps; avoid duplicating existing learners.
- [x] Draft the Core Learning Model v0.1 mathematical specification.
- [ ] Review representation, predictor update, residual learning, context memory, action scoring, and persistence equations.
- [ ] Align the model with the existing V0.3 cognitive engine, E004.1P/E004.2B memory/retrieval, and task-engine contracts.
- [ ] Freeze the mathematical model and validation protocol before implementation.

### CLM-0.2 — Multi-variable end-to-end environment
After CLM-0.1 review:
- Extend the existing scalar agent to a small multi-variable environment.
- Preserve the complete observe → predict → act → compare → learn → persist → restart loop.
- Learn relationships among state variables and action channels from experience.
- Introduce competing goals with explicit, testable goal weights/priorities.
- Reuse the additive learner as a baseline; add a residual interaction learner only if the predeclared test requires it.
- Do not use EHN or an LLM as a required learning component.

### CLM-0.3 — Retention and changed-environment transfer
- Test whether the same learned relationships can be reused after a change in surface values, action combinations, or environment regime.
- Measure both new-environment adaptation and old-environment retention.
- Compare a single model with bounded context memory; retain the context bank only if it improves predeclared measures without unacceptable first-encounter or memory costs.
- Keep all held-out data evaluation-only.

### CLM-0.4 — BRAIN-OS memory and cognitive-engine integration
- Integrate predictive state through the existing persistence adapter and E004.1P SQLite knowledge store.
- Reuse E004.2B associative retrieval and provenance-bearing knowledge records.
- Connect the learner to the existing general cognitive cycle and task engine through explicit contracts.
- Preserve authorization, evaluator, recovery, and task-completion boundaries.
- Keep Qwen optional and outside the learning/prediction/action loop.

### CLM-0.5 — Real-world knowledge task
Use a small, evidence-backed knowledge task (including the planned Thirukkural Tamil-to-English example) only after the core learning and memory contracts work. Reuse shared BRAIN-OS knowledge acquisition, provenance, review, and retrieval. Do not build a separate translation engine or claim translation quality without held-out evaluation.

## Validation rules

- Every prediction is recorded or scored before its outcome is revealed.
- Separate development, calibration, and held-out evaluation streams.
- Freeze model and thresholds before held-out evaluation.
- Use seeded repeated runs and report per-seed metrics, confidence intervals, parameter count, memory use, and CPU time.
- Compare against simple baselines and ablations; a more complex model must earn its complexity.
- Test restart equality and continuation without replaying bootstrap observations.
- Preserve negative and neutral results; do not tune against held-out results.
- Technical CI success is not scientific acceptance.

## Scope and governance

- EHN-1 remains frozen; EHN-3 remains a separate experimental track.
- Preserve all historical code, plans, and result documents.
- Do not modify `main`, merge branches, approve PRs, or promote an experiment without explicit user approval.
- This stage adds mathematical documentation only. No learning implementation or neuron code is changed.
