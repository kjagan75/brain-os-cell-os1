# Sprint 1.1.5-E1.2 — Conditional uncertainty calibration results

Date: 2026-12-13  
PR: #135 — `sprint-1/integrated-learning-loop`  
Exact validated head: `371a6ca23e5e72ae90c49ea54182629cc83f2501`

## Decision

**E1.2 implementation and exact-head validation passed; the conditional-calibration promotion gate did not fully pass.** Aggregate coverage is within the 87–93% target for both estimators, and conditional intervals are not indiscriminately widened overall. However, two adequately sampled action-region cells over-cover above 93% for each estimator. Far-region cells are under-sampled and fall back to the pooled multiplier. Do not promote either estimator or unblock E2/E3 on this result alone.

No model parameters, estimator features, support thresholds, planner, memory gate, or action-selection behavior changed.

## Exact-head validation and retained evidence

- BRAIN-OS CI run #49118275364: **success**. Sprint 1 integration tests and end-to-end restart experiment passed; dedicated E1, E1.1 and E1.2 evidence jobs passed.
- BRAIN-OS E2E Research Validation run #49118275325: **success**. All eight E2E suites and benchmark-evidence retention passed.
- E1.2 artifact: `brain-os-sprint1-e1-2-evidence`, ID `16677891836`.
- Artifact SHA-256: `98592057763e2bad07010f431cace1fd8885086545cdc99b1bc7175c8a9487c1`.
- Runner source commit recorded in artifact: `371a6ca23e5e72ae90c49ea54182629cc83f2501`.

## Protocol

Both estimators and the E1.1 paired affine sensor map were reconstructed deterministically from the frozen E1.1 training/alignment partitions. No E1.2 test data was used to fit models, choose thresholds, or adjust calibration.

| Partition | Seeds | Samples | Use |
|---|---:|---:|---|
| Frozen E1.1 training | 19500–19531 | 2,560 | Reconstruct frozen estimators |
| Frozen E1.1 alignment | 19600–19615 | 1,280 paired observations | Reconstruct frozen affine sensor map |
| E1.2 calibration | 20000–20023 | 1,920 | Fit independent conditional multipliers |
| E1.2 validation | 20050–20065 | 1,280 | Preflight only |
| E1.2 untouched test | 20100–20123 | 1,920 | Confirmatory coverage and interval width |

All partitions are disjoint. Each seed uses 80 transitions, six-step targets and gamma 0.85. The calibration target is 90%. The 15 action × region cells use fixed regions: near radius <0.5; middle 0.5–<1.0; far >=1.0. Cells with fewer than 60 supported calibration samples use the finite-sample-corrected global pooled residual quantile. Production and candidate are calibrated independently.

## Aggregate untouched results

| Metric | Production local-kernel | Goal-relative candidate |
|---|---:|---:|
| Supported test samples | 1,917 / 1,920 | 1,917 / 1,920 |
| Aggregate coverage | 91.39% | 91.60% |
| Mean interval width | 0.47777 | 0.45762 |
| Pooled-only counterfactual width | 0.47356 | 0.45070 |
| Conditional / pooled width ratio | 1.0089 | 1.0154 |
| Calibration cells using pooled fallback | 5 / 15 | 5 / 15 |

Both aggregate coverage gates passed. Candidate conditional intervals were 4.2% narrower than production intervals on average. Candidate conditional calibration increased mean width only 1.54% over its pooled-only counterfactual, so the global no-indiscriminate-widening check passed.

## Candidate action and region coverage

| Subgroup | Test samples | Coverage | Mean interval width |
|---|---:|---:|---:|
| Action 0 | 385 | 93.77% | 0.45043 |
| Action +1 | 374 | 92.25% | 0.48545 |
| Action -1 | 373 | 90.08% | 0.44820 |
| Action -0.5 | 417 | 91.37% | 0.44729 |
| Action +0.5 | 368 | 90.49% | 0.45811 |
| Near | 1,147 | 90.32% | 0.42682 |
| Middle | 705 | 93.76% | 0.50471 |
| Far | 65 | 90.77% | 0.49039 |

## All action-region cells

Each cell's calibration count and test count are shown separately. “Pooled” means the calibration cell had fewer than 60 supported samples and used the global pooled multiplier. Coverage in far cells is descriptive only because test counts are small.

| Action | Region | Candidate cal n / source | Candidate test n / coverage | Production cal n / source | Production test n / coverage |
|---:|---|---:|---:|---:|---:|
| -1 | Near | 216 / cell | 233 / 89.27% | 216 / cell | 233 / 90.99% |
| -1 | Middle | 150 / cell | 123 / 91.06% | 150 / cell | 123 / 90.24% |
| -1 | Far | 15 / pooled | 17 / 94.12% | 15 / pooled | 17 / 94.12% |
| -0.5 | Near | 217 / cell | 225 / 90.67% | 217 / cell | 225 / 90.22% |
| -0.5 | Middle | 113 / cell | 173 / 92.49% | 113 / cell | 173 / 95.95% |
| -0.5 | Far | 15 / pooled | 19 / 89.47% | 15 / pooled | 19 / 100.00% |
| 0 | Near | 201 / cell | 231 / 92.21% | 201 / cell | 231 / 88.74% |
| 0 | Middle | 113 / cell | 146 / 95.89% | 113 / cell | 146 / 92.47% |
| 0 | Far | 13 / pooled | 8 / 100.00% | 13 / pooled | 8 / 100.00% |
| +0.5 | Near | 255 / cell | 231 / 90.04% | 255 / cell | 231 / 92.64% |
| +0.5 | Middle | 124 / cell | 126 / 92.86% | 124 / cell | 126 / 92.86% |
| +0.5 | Far | 32 / pooled | 11 / 72.73% | 32 / pooled | 11 / 100.00% |
| +1 | Near | 252 / cell | 227 / 89.43% | 252 / cell | 227 / 87.22% |
| +1 | Middle | 141 / cell | 137 / 96.35% | 141 / cell | 137 / 94.16% |
| +1 | Far | 18 / pooled | 10 / 100.00% | 18 / pooled | 10 / 80.00% |

### Conditional gate outcome

- Candidate: 8 of 10 adequately powered action-region cells were within 87–93%; `0|middle` (95.89%, n=146) and `+1|middle` (96.35%, n=137) exceeded the upper bound.
- Production: 8 of 10 adequately powered cells were within range; `-0.5|middle` (95.95%, n=173) and `+1|middle` (94.16%, n=137) exceeded the upper bound.
- No adequately powered cell was below 87%. The failures are over-coverage, not demonstrated under-coverage.
- All five far cells fell back to the pooled multiplier because calibration counts were only 13–32. Their untouched test counts were 8–19 per cell; neither a pass nor a reliable failure can be inferred from those small samples.
- The E1.2 gate flags therefore show: both aggregate coverage gates passed; both adequately-powered action-region gates failed due to over-coverage; candidate no-indiscriminate-widening passed.

## Interpretation and next step

Conditional calibration identifies meaningful action-region heterogeneity, especially in the middle region. The candidate's middle-region cells can be more conservative than required, while the far-region cells do not yet have enough calibration data for cell-specific estimates. A single global multiplier is not the whole problem, but E1.2 does not yet justify a promotion.

Do not tune against these untouched seeds. The next experiment should use fresh partitions to increase far-region calibration support and investigate the two middle-region over-coverage cells, while keeping both estimators frozen. Any revised calibration must be frozen before another untouched evaluation. E2 shadow evaluation and E3 policy evaluation remain blocked pending a satisfactory conditional-calibration result.
