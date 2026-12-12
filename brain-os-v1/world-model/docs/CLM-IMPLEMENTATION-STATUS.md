# CLM Representation Discovery — Implementation Status

**Implementation branch:** `brain-os-core-learning-model-v0-1`  
**v0.1 tested commit:** `2786fd8c9fa34e0e63c7b44c49e099324c277eeb`  \n**v0.1.1 implementation:** validated in CI run #48972223096  
**CI:** [Run 48970616848 — success](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48970616848)

## v0.1 baseline (preserved)\n\nThe original v0.1 implementation, protocol, results and artifact remain the baseline. Its feature-budget saturation and null-world false-selection limitations are not erased by the follow-up.\n\n## v0.1.1 implementation submitted to CI\n\n- Frozen protocol: [CLM v0.1.1 validation protocol](CLM-REPRESENTATION-DISCOVERY-PROTOCOL-V0.1.1.md).\n- Added calibration-selected complexity penalty with fixed multipliers 1, 2, 4, 8 and 16 and the one-standard-error rule.\n- Added persisted penalty state while retaining compatibility with v0.1 model JSON/SQLite records.\n- Added feature-family selection and ablation reporting, null-world controls, changed-sensor-map adaptation/retention, and CPU/heap/SQLite measurements.\n- Added v0.1.1 regression tests, package command and CI benchmark/artifact.\n- Final CLM validation job: [CI run #48972223096](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48972223096), success. Both original v0.1 and v0.1.1 benchmark commands, unit/persistence tests and artifacts completed.\n\n## Implemented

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

## Next increment

Freeze a new protocol before any further confirmatory run. Pre-register null-world false-selection tolerance; report feature-family recovery; address feature-budget saturation; add calibration, resource accounting and changed-sensor-map transfer. Use fresh seeds. Keep integration with V0.3, E004 and task engine out of scope until this follow-up passes.


## v0.1.2 mathematical review and protocol

- Mathematical review: [CLM v0.1.2 Mathematical Review](CLM-MATHEMATICAL-REVIEW-V0.1.2.md).
- Frozen validation protocol: [CLM v0.1.2 Validation Protocol](CLM-VALIDATION-PROTOCOL-V0.1.2.md).
- Review identifies a conditional-gain correction for correlated features, an explicit complexity objective, and a comparison with elastic-net sparse readout.
- Protocol defines disjoint development (2001–2010), calibration (2101–2120), confirmatory interaction (3001–3020) and confirmatory null (4001–4020) seed ranges.
- **Status:** documentation committed; no v0.1.2 code changes, calibration, confirmatory evaluation, merge or integration have been performed or authorised.
