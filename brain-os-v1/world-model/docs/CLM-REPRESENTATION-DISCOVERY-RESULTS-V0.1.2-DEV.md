# CLM v0.1.2 — Development-Only Results

**Status:** Development diagnostics only; not calibration or confirmatory evidence.  
**Branch:** `brain-os-core-learning-model-v0-1`  
**Workflow:** [BRAIN-OS CI run #48974822688](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48974822688)  
**Artifact:** [clm-v012-development-diagnostics](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48974822688/artifacts/16616034915)

## Purpose and data boundary

The development sweep used only the frozen development seed range 2001–2010. Each seed used 700 isolated/no-op warm-up rows, 40 joint-action rows and 500 development held-out joint-action rows. These values are for implementation diagnostics and debugging only. They are not included in calibration or confirmatory estimates.

Fixed smoke settings (not selected or tuned):
- Candidate A: `kappa = 2`.
- Candidate B: `rho = 0.75`, `alpha = 0.1 × alpha_max(training)`.

No calibration seeds 2101–2120 or confirmatory seeds 3001–3020 / 4001–4020 were used.

## Aggregate diagnostics

| Measure | Candidate A: conditional forward | Candidate B: elastic net |
|---|---:|---:|
| Mean development MAE | 0.21419 | **0.11261** |
| Mean representation count | 13.7 | 23.0 |
| Mean fit time | 11.36 ms | 24.86 ms |
| Solver iterations | Not applicable | 1,472.1 |

Representation count includes the eleven base terms plus active nonlinear terms, following the frozen protocol's counting convention.

## Interpretation

- Both implementations produce finite held-out predictions on all ten development seeds.
- Candidate A's fixed smoke setting is relatively compact but its mean representation count remains above the protocol's median target of 12.
- Candidate B's fixed smoke setting predicts better in this development slice but selects substantially more than the protocol's maximum of 16. It therefore does **not** pass the compactness gate at this smoke setting.
- The calibration procedure may select a more regularised configuration, but this report does not select one or imply that it will pass.
- These results are not a fair comparative estimate: the settings are fixed diagnostic values, not globally calibrated configurations.

## Decision

The development-only sweep establishes that both selectors execute successfully on the development seeds. It does not establish scientific acceptance, feature compactness, null-world behaviour or confirmatory generalisation. Calibration remains a separate, not-yet-executed stage. No confirmatory seed has been accessed.
