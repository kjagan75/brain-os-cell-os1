# CLM v0.1.3 — Fresh Validation Protocol (Draft)

**Status:** Frozen v0.1.3 protocol revision 1; calibration execution not authorised.  
**Solver specification:** [CLM v0.1.3 Solver Review](CLM-V0.1.3-SOLVER-REVIEW.md)  
**Parent failure evidence:** [CLM v0.1.2 Calibration Failure Review](CLM-V0.1.2-CALIBRATION-FAILURE-REVIEW.md)

## 1. Purpose

Validate the v0.1.3 Candidate B solver reliability changes without reusing the failed v0.1.2 calibration partition. The learning objective, 64-feature grammar, Candidate A method, Candidate B alpha/rho grid, training/calibration/held-out structure and scientific acceptance gates remain unchanged unless this protocol is explicitly revised.

This protocol freezes the experiment design and solver tolerances. It does not authorise any calibration or confirmatory run.

## 2. Fresh seed partitions

| Partition | Seeds | Purpose |
|---|---:|---|
| Development | 5001–5010 | Solver fixtures and debugging only |
| Calibration | 5101–5120 | Select one global configuration per candidate |
| Confirmatory interaction | 6001–6020 | One frozen predictive/compactness evaluation |
| Confirmatory null | 7001–7020 | One frozen false-selection/null-degradation evaluation |

The failed v0.1.2 calibration seeds 2101–2120 are permanently excluded from v0.1.3 selection. The v0.1.2 development seeds 2001–2010 may remain historical solver-development evidence but must not be pooled into v0.1.3 performance estimates. No v0.1.3 confirmatory seed may be used for debugging or calibration.

## 3. Per-seed data structure

Interaction seeds:
- 700 isolated/no-op warm-up rows;
- 40 joint-action discovery rows;
- five independent calibration blocks of 60 rows (300 total);
- 500 held-out joint-action rows.

Null seeds:
- 700 isolated/no-op warm-up rows;
- 40 joint-action discovery rows;
- five independent calibration blocks of 60 rows;
- 300 held-out joint-action rows;
- interaction coefficient exactly zero.

Training-only standardisation remains mandatory. Fit on 740 training rows, use calibration blocks for configuration choice, then refit on 740 + 300 rows after configuration freeze. Held-out outcomes are scored once and never used for fitting, tuning, adaptation or threshold selection.

## 4. Frozen candidates and controls

- Baseline L: fixed 11 base features.
- Baseline V11: unchanged frozen v0.1.1 selector.
- Candidate A: v0.1.2 conditional forward selector, unchanged.
- Candidate B: v0.1.3 KKT-checked, warm-started elastic-net solver, same objective and alpha/rho grid as v0.1.2.
- Deterministic random-feature control, matched to nonlinear feature count.
- Shuffled-training-outcome control, permuting training outcomes only.
- Action-blind baseline.

No latent factors, hidden mapping matrices, hidden coefficients or environment labels may be supplied to a learner.

## 5. Candidate B calibration requirements

For each seed and rho:
1. Calculate alphaMax from that seed's training rows only.
2. Generate the same 20-point descending alpha path from alphaMax to 1e-3 alphaMax.
3. Fit the largest alpha from zero.
4. Warm-start each lower-alpha fit from the previous converged solution for that same seed/rho.
5. Require both coefficient-change and KKT-residual tolerances.
6. Record alpha, alphaMax, rho, alpha index, seed, iteration count, objective, KKT residual, maximum coefficient change, active count and warm-start provenance.
7. Abort calibration on any non-converged fit. Do not silently skip a configuration or select from a partial grid.

Frozen Candidate B solver tolerances (absolute): coefficient-change tolerance = `1e-7`; maximum coordinate-wise KKT violation = `1e-7`; maximum complete sweeps = `20000`; zero-coefficient KKT classification epsilon = `1e-10`. All four values are embedded in the calibration freeze record and must match exactly in the confirmatory evaluator. The solver must satisfy both coefficient-change and KKT conditions. Revision 1 aligns the coefficient-change tolerance to the KKT tolerance: the first fresh development alpha-path check reached KKT residual `6.65e-8` with maximum coefficient change `7.25e-8` at the iteration cap. The original `1e-8` coefficient-change threshold rejected this numerically acceptable point despite KKT satisfaction. The revised `1e-7` threshold is frozen before calibration; no calibration partition was inspected or used for this adjustment. No automatic tolerance relaxation, ridge addition, failed-configuration skipping or iteration-limit escalation is permitted.

## 6. Calibration and freeze

Use only seeds 5101–5120. Retain the existing A/B configuration grids and one-standard-error parsimony selection rule. Produce one global configuration per candidate, full per-seed diagnostics and a source-commit freeze record.

Calibration output must identify protocol CLM-V0.1.3-FRESH-VALIDATION-PROTOCOL, the exact 40-character source commit, runtime versions, all solver settings, per-seed alphaMax and the complete Candidate A/B configuration grid. Calibration is one-shot and fail-closed. A valid freeze artifact is required before confirmatory approval can be requested.

## 7. Confirmatory acceptance gates

Carry forward the v0.1.2 pre-registered gates unchanged:
- at least 20% held-out MAE improvement over linear with paired 95% CI lower bound above zero;
- candidate beats random-feature and shuffled-outcome controls by paired 95% CI lower bounds above zero;
- median total selected feature count at most 12 and no run above 16;
- no more than 1/20 null seeds selects a nonlinear feature;
- paired 95% CI upper bound for null-world MAE degradation versus linear no greater than 5%;
- report feature frequencies, Jaccard stability, prediction variation, family counts, resource use and SQLite restart/update evidence;
- disclose every failed seed and solver diagnostic.

A full pass supports only compact predictive feature selection within the supplied synthetic grammar.

## 8. Protocol revision record

- Revision 0 initially set coefficient-change tolerance to `1e-8`.
- Development-only validation exposed a boundary fit with KKT residual below `1e-7` but coefficient change `7.25e-8` after 20,000 sweeps.
- Revision 1 sets coefficient-change tolerance to `1e-7`; KKT tolerance remains `1e-7`, max sweeps remains 20,000, and zero-coefficient epsilon remains `1e-10`.
- This revision was made using development evidence only, before calibration execution. Calibration seeds 5101–5120 and confirmatory seeds 6001–6020 / 7001–7020 remain untouched.

## 9. One-shot execution and governance

The v0.1.2 one-shot claim and failed attempt remain intact. v0.1.3 requires new one-shot guards and a distinct output location. Do not reuse the v0.1.2 issue marker, output file or seed ranges.

Before execution, separately approve:
1. the v0.1.3 calibration execution (this protocol and its tolerances are now frozen);
2. the resulting calibration freeze record after reviewing selected configurations and diagnostics;
3. the one-shot confirmatory evaluation.

The calibration workflow and confirmatory workflow are separate issue-comment triggers. Calibration command: `!run-clm-v013-calibration`. Confirmatory command: `!run-clm-v013-confirmatory <calibration-run-id> <calibration-source-commit>`. The confirmatory workflow must download the named calibration artifact, check its source commit against the experiment checkout, validate the frozen protocol/tolerances, and claim its own one-shot marker before generating any confirmatory data.

No calibration or confirmatory execution is authorised by this draft. No merge, PR promotion or integration is authorised.
