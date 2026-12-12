# CLM v0.1.2 Calibration Harness

**Status:** Implemented; synthetic-fixture tests pending CI. Calibration execution has not been authorised or performed.
**Branch:** `brain-os-core-learning-model-v0-1`
**Protocol:** [Frozen v0.1.2 validation protocol](CLM-VALIDATION-PROTOCOL-V0.1.2.md)

## Scope

The harness implements the calibration-only configuration selection stage:
- Candidate A: six frozen `kappa` values: 0.25, 0.5, 1, 2, 4, 8.
- Candidate B: four frozen `rho` values and 20 training-derived logarithmic alpha values per rho.
- Five independent 60-row calibration blocks per seed.
- Seed-level mean calibration MAE as the independent unit for the one-standard-error calculation.
- One-standard-error parsimony selection, with mean active feature count as the primary tie-breaker.
- Five-fold calibration-block resampling for feature-selection frequency, pairwise Jaccard similarity, and prediction-range stability.
- Per-fit elapsed time, CPU user/system time, heap delta, feature count and solver-iteration diagnostics.

The module also exports pure helpers for testing the frozen grid, one-standard-error rule and stability summaries using synthetic fixtures.

## Data boundary

The executable calibration function generates only seeds 2101–2120. It rejects a seed outside that range. It does not import, generate, or read confirmatory interaction seeds 3001–3020 or null seeds 4001–4020.

The harness is **not** wired into CI. CI may run its unit tests, but does not execute the calibration command. The command below is intentionally manual and must not be run until the user explicitly authorises calibration execution:

```bash
npm run clm:discovery:v012:calibrate --prefix brain-os-v1/world-model
```

## Freeze output

The JSON output records the selected A and B configurations, candidate diagnostics, seed/block errors, resample stability and runtime measurements. Preserve the exact source commit alongside the output. The selected configurations must be frozen before any confirmatory run.

## Explicitly not included

This stage does not execute calibration, evaluate confirmatory/null partitions, compare confirmatory controls, make scientific acceptance decisions, modify main, create a PR, or merge/integrate the candidate.
