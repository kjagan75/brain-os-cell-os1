# CLM Representation Discovery — Implementation Status

**Implementation branch:** `brain-os-core-learning-model-v0-1`  
**v0.1 tested commit:** `2786fd8c9fa34e0e63c7b44c49e099324c277eeb`  
**v0.1.1 implementation:** validated in CI run #48972223096  
**CI:** [Run 48970616848 — success](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48970616848)

## v0.1 baseline (preserved)

The original v0.1 implementation, protocol, results and artifact remain the baseline. Its feature-budget saturation and null-world false-selection limitations are not erased by the follow-up.

## v0.1.1 implementation submitted to CI

- Frozen protocol: [CLM v0.1.1 validation protocol](CLM-REPRESENTATION-DISCOVERY-PROTOCOL-V0.1.1.md).
- Added calibration-selected complexity penalty with fixed multipliers 1, 2, 4, 8 and 16 and the one-standard-error rule.
- Added persisted penalty state while retaining compatibility with v0.1 model JSON/SQLite records.
- Added feature-family selection and ablation reporting, null-world controls, changed-sensor-map adaptation/retention, and CPU/heap/SQLite measurements.
- Added v0.1.1 regression tests, package command and CI benchmark/artifact.
- Final CLM validation job: [CI run #48972223096](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48972223096), success. Both original v0.1 and v0.1.1 benchmark commands, unit/persistence tests and artifacts completed.

## Implemented

- Bounded 64-feature candidate grammar from eight raw sensor channels and two action channels.
- Online sufficient-statistic accumulation and greedy outcome-informed feature selection, capped at 16 features.
- Ridge-stabilised selected readout; no raw observation rows retained.
- Hidden mixed-sensor world with isolated-action warm-up and joint-action discovery.
- SQLite model persistence, exact probe-prediction restoration, and continuation after restart.
- Linear, random-feature, shuffled-outcome and action-blind controls.
- Twenty-seed benchmark and per-seed output artifact.

## Technical validation

- World-model suite: 42/42 tests passed.
- CLM 20-seed benchmark completed successfully.
- Shared-core regression and all applicable BRAIN-OS CI jobs passed.
- The SQLite restart test verified identical predictions and one further learning update after reopening.

## Initial scientific evidence

- Adaptive held-out MAE: 0.14545 (95% CI 0.14206–0.14885).
- Linear held-out MAE: 0.32189 (95% CI 0.31393–0.32984).
- Paired relative MAE reduction vs linear: 54.8%; paired 95% CI for absolute reduction 0.16884–0.18403.
- Paired comparisons also beat random-feature, shuffled-outcome and action-blind controls.
- Null-world MAE: 0.003109 adaptive vs 0.003106 linear; relative degradation 0.12% (95% CI -0.04% to 0.27%).
- Nonlinear candidate features selected in 20/20 interaction seeds; selected budget saturated at 16/16 in every seed.
- Explicit action-pair feature (a_0a_1) selected in 0/20 seeds.
- Null-world nonlinear feature selection occurred in 2/20 seeds (10%). Protocol v0.1 did not pre-register a numerical false-selection tolerance, so this criterion remains unscored.

Full evidence: [CLM Representation Discovery Results v0.1](CLM-REPRESENTATION-DISCOVERY-RESULTS-V0.1.md).

## Interpretation

This supports bounded nonlinear feature selection and held-out predictive transfer inside a designer-supplied feature grammar. It does not show full recovery of the planted interaction equation, arbitrary representation invention, semantic understanding, or AGI.

## v0.1.2 mathematical review and protocol

- Mathematical review: [CLM v0.1.2 Mathematical Review](CLM-MATHEMATICAL-REVIEW-V0.1.2.md).
- Frozen validation protocol: [CLM v0.1.2 Validation Protocol](CLM-VALIDATION-PROTOCOL-V0.1.2.md).
- Review identifies a conditional-gain correction for correlated features, an explicit complexity objective, and a comparison with elastic-net sparse readout.
- Protocol defines disjoint development (2001–2010), calibration (2101–2120), confirmatory interaction (3001–3020) and confirmatory null (4001–4020) seed ranges.
- **Document approval:** User approved both v0.1.2 documents on 2026-12-12. The mathematical review and frozen protocol are accepted as the specification for the next increment.
- **Implementation status:** Candidate A and B are implemented on this isolated branch. Development-only correctness and smoke validation passed in CI run #48974822688. Calibration and confirmatory evaluation have not been run. No merge or integration has occurred.

## v0.1.2 implementation

- Added `src/clm-v012-selectors.mjs` with Candidate A conditional forward selection using Cholesky solves, Schur-complement conditional gains, near-zero-energy rejection and the explicit complexity objective.
- Added Candidate B deterministic elastic-net coordinate descent, training-only centring/scaling, zero-variance handling, deterministic alpha-max and 20-point logarithmic alpha grid.
- Both models retain sufficient statistics only. SQLite persistence restores exact predictions and supports another observation/update after restart.
- Added correctness fixtures for direct conditional-gain agreement, duplicate and near-collinear candidates, elastic-net closed-form reference agreement, train-only scaling, zero-variance columns, finite outputs and SQLite resume.
- Added a development-only ten-seed sweep restricted to seeds 2001–2010. No calibration or confirmatory seed was used.
- World-model test suite: **55/55 passed**.
- Development-only mean MAE: Candidate A **0.21419** (mean 13.7 terms; 11.36 ms), Candidate B **0.11261** (mean 23.0 terms; 24.86 ms). These fixed smoke settings are not calibrated and are not acceptance evidence. Candidate B exceeds the 16-term compactness limit at its smoke setting.
- Full applicable CI run: [#48974822688 — success](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48974822688).
- Development report: [CLM v0.1.2 Development Results](CLM-REPRESENTATION-DISCOVERY-RESULTS-V0.1.2-DEV.md).

## v0.1.2 calibration harness implementation

- Added `src/clm-v012-calibration.mjs` with the frozen A/B configuration grids, seed-level one-standard-error selection, parsimony tie-break, calibration-block resampling stability, and per-fit CPU/elapsed/heap/solver diagnostics.
- Added synthetic-fixture tests for the one-standard-error rule, calibration grid dimensions/alpha range, frozen seed-range declaration, and the separation of feature-identity from prediction stability.
- Added the explicit manual command `clm:discovery:v012:calibrate`; it is not wired into CI. CI runs only the synthetic-fixture tests, not the calibration command.
- Harness documentation: [CLM v0.1.2 Calibration Harness](CLM-CALIBRATION-HARNESS-V0.1.2.md).
- **Execution boundary:** calibration seeds 2101–2120 have not been generated or evaluated. Confirmatory interaction/null seeds 3001–3020 and 4001–4020 remain untouched.

## Remaining v0.1.2 stages

1. Complete CI validation of the calibration harness helpers without invoking the calibration command.
2. Run calibration seeds 2101–2120 only after explicit authorisation; record and freeze one global configuration per candidate.
3. Build/verify confirmatory controls and reporting, then run confirmatory interaction seeds 3001–3020 and null seeds 4001–4020 only after separate explicit authorisation.
4. Review every scientific acceptance gate before any PR, merge or integration.
