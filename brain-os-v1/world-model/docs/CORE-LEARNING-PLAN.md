# BRAIN-OS Core Learning Model — Agile Plan

**Status:** Active; CLM v0.1.2 selectors implemented and development-only validation passed; calibration and confirmatory stages remain pending.  
**Branch:** `brain-os-core-learning-model-v0-1`  
**Current stage:** CLM v0.1.2 Candidate A/B implementation and development checks complete on the isolated branch; no calibration or confirmatory run has been executed.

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
- [x] Freeze CLM v0.1.1 protocol with an operational null-world false-selection gate and fresh seeds.

### CLM-0.2 — Multi-variable end-to-end environment and representation discovery
- [x] Create a hidden two-factor, eight-sensor environment with two action channels.
- [x] Implement a 64-feature generic candidate grammar and online outcome-informed selection, capped at 16 features.
- [x] Keep only sufficient statistics in the active learner; retain zero raw observation rows.
- [x] Add SQLite model persistence, exact restart prediction restoration, and continued learning after restart.
- [x] Compare against linear, random-feature, shuffled-outcome, and action-blind controls over 20 seeds.
- [x] Demonstrate held-out prediction improvement on new state/action combinations.
- [x] Confirm calibration-selected complexity control in v0.1.1 did not resolve feature-budget saturation (16/16 in every seed); retain as a documented failed gate.\n- [x] Review conditional feature gain, collinearity, total-model complexity and sparse readout alternatives for v0.1.2.\n- [x] Freeze v0.1.2 protocol comparing conditional forward selection and elastic-net sparse readout using disjoint development, calibration and confirmatory seed ranges.\n- [ ] Obtain explicit authorisation before implementing v0.1.2; no code or benchmark changes are authorised yet.
- [ ] Quantify sensor-pair, sensor-action and action-pair selection/ablation evidence; direct action-pair recovery remains unproven.
- [x] Implement distinct calibration stream, penalty-grid selection and resource instrumentation; confirmatory measurements pending.

### CLM-0.3 — Retention and changed-environment transfer
- [x] Test transfer to new state values and joint-action combinations under the same hidden sensor mapping.
- [ ] Evaluate changed-sensor-map adaptation and old-map retention under the frozen v0.1.1 protocol.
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


### CLM v0.1.1 — Confirmatory validation increment
- [x] Freeze protocol before code changes: fresh seeds 1001–1020, separate calibration and held-out streams, null-world tolerance, feature-family reporting, changed mapping and resource accounting.
- [x] Add calibration-selected complexity penalty using the fixed grid and one-standard-error rule.
- [x] Add persistence compatibility for existing v0.1 SQLite model state.
- [x] Add benchmark reporting for feature-family selection/ablation, null controls, changed-map adaptation/retention, CPU time, heap delta and SQLite bytes.
- [x] Add dedicated CI benchmark and regression tests.
- [x] Confirm unit tests and the v0.1.1 benchmark pass in GitHub Actions (CLM job in run #48972223096).
- [x] Review all pre-registered gates: predictive, null-world and persistence/resource checks passed; median feature-count gate failed (16/16 in every seed). See CLM v0.1.1 results.
- [ ] Revisit complexity control through a new mathematical review and protocol; do not integrate yet. No integration, PR promotion or merge is authorised by this stage.


### CLM v0.1.2 — Mathematical review and frozen protocol
- [x] Review current selector mathematics and identify conditional-gain, collinearity, complexity-objective and solver-stability issues.
- [x] Add `CLM-MATHEMATICAL-REVIEW-V0.1.2.md`.
- [x] Add `CLM-VALIDATION-PROTOCOL-V0.1.2.md` with frozen candidate methods, seed partitions, calibration procedure, acceptance gates, controls and stop conditions.
- [ ] User approval to implement candidates A and B.
- [ ] Implement and validate correctness fixtures on development data only.
- [ ] Run calibration, freeze global configurations, then execute confirmatory interaction and null-world tests once.
- [ ] Review scientific gates before considering any PR, merge or integration.

The v0.1.2 documents do not authorise implementation or held-out execution. The branch remains isolated and `main` is unchanged.


### CLM v0.1.3 — Candidate B solver reliability

- [x] Preserve v0.1.2 failure report and create isolated v0.1.3 branch.
- [x] Specify KKT convergence conditions while retaining the same elastic-net objective.
- [x] Implement KKT-residual validation and convergence diagnostics.
- [x] Implement warm-started descending-alpha solver path in the calibration harness.
- [x] Add development tests for convergence, warm/cold objective agreement and failure diagnostics.
- [x] Block accidental reuse of the failed v0.1.2 one-shot calibration partition.
- [ ] Re-run the isolated world-model CI suite on the latest v0.1.3 commit; first run found one persistence-tolerance assertion, subsequently corrected but not yet revalidated.
- [x] Draft fresh v0.1.3 validation protocol with disjoint new seed ranges; review and numerical tolerance freeze still required. No execution is authorised.
- [ ] Obtain separate approval before any new calibration execution.


### CLM v0.1.3 frozen validation and execution pipeline

- [x] Freeze disjoint partitions: development 5001–5010, calibration 5101–5120, interaction confirmation 6001–6020, null confirmation 7001–7020.
- [x] Freeze solver tolerances: coefficient-change 1e-8, KKT residual 1e-7, 20,000 maximum sweeps, zero-coefficient epsilon 1e-10.
- [x] Implement separate v0.1.3 calibration and confirmatory modules and package commands.
- [x] Validate the freeze protocol ID, exact solver tolerances, source commit and frozen Candidate A/B configuration before confirmation.
- [x] Add separate one-shot issue-comment workflow definitions for calibration and confirmation.
- [x] Validate latest branch CI after pipeline additions: 76/76 world-model tests passed; run #48989187710 succeeded.
- [x] Install the two execution-only issue-comment dispatchers on `main` so mobile comment triggers are available; main CI run #48989202759 succeeded. Only workflow files were added to main; experiment implementation remains isolated.
- [ ] Obtain separate approval to execute the one-shot v0.1.3 calibration.
- [ ] Review calibration selections and freeze artifact before separately authorising confirmation.
