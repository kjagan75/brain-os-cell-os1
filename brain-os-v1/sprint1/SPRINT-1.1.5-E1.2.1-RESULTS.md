# Sprint 1.1.5-E1.2.1 — Conditional calibration refinement results

Date: 13 December 2026  
Exact experiment source head: c4948089347ded26965208efbd6f8e2f9c4fa4e6  
PR: #135 — draft, unmerged

## Decision

**E1.2.1 completed as a diagnostic; conditional-calibration gate failed.** The experiment shows that broad action × region cells still contain substantial residual heterogeneity. Far-region support is also materially lower than near/middle support. Do not promote either estimator or unblock E2/E3.

## Exact-head validation and evidence

- BRAIN-OS CI run #49127197151: E1.2.1 dedicated evidence job passed; Sprint 1 integration tests passed; E1, E1.1, E1.2 and shared-core validation jobs passed. The full Sprint 1 restart/evidence step was still running when this result note was prepared.
- BRAIN-OS E2E Research Validation #49127197161: **success**, all eight suites and benchmark-evidence retention passed.
- E1.2.1 artifact: brain-os-sprint1-e1-2-1-evidence, ID 16682055078.
- Artifact SHA-256: 02460bc6115e330014f89dd6d11cae36eac6f13ea7435062598a7ffca3cb0fbf.
- Runner source commit recorded in artifact: c4948089347ded26965208efbd6f8e2f9c4fa4e6.
- Full runner elapsed time: 4,224 ms.

## Protocol

- Reconstructed the frozen production local-kernel estimator and 10-feature goal-relative ridge candidate from E1.1 training seeds 19500–19531.
- Reconstructed the paired affine alternate-to-base sensor map from E1.1 alignment seeds 19600–19615.
- Calibration, validation and untouched-test pools used separate seed bases 21000, 31000 and 41000.
- Requested 800 calibration, 200 validation and 800 untouched-test samples for each of the 15 action × region cells.
- Each rollout fixes the first action and uses seeded exploratory continuation for the remaining horizon (six steps, gamma 0.85).
- The experiment harness stratifies reachable states by encoded base-latent region. The estimators receive encoded observations only; no hidden simulator state is supplied to the learner.
- 95% Wilson intervals are reported. A point estimate alone cannot establish a subgroup pass.

## Aggregate untouched results

| Metric | Production local-kernel | Goal-relative candidate |
|---|---:|---:|
| Supported sample rate | 91.83% | 91.83% |
| Coverage | 92.69% | 89.17% |
| 95% Wilson interval | [92.18%, 93.16%] | [88.57%, 89.73%] |
| Mean interval width | 0.63316 | 0.48920 |
| Pooled-only mean width | 0.60384 | 0.48571 |
| Conditional / pooled width ratio | 1.0486 | 1.0072 |

Candidate aggregate coverage interval is inside the 87–93% target. Production's upper Wilson bound slightly exceeds 93%, so its aggregate result is inconclusive against the strict interval-containment gate. Both interval-width ratios remain within the 5% no-indiscriminate-widening limit.

## Conditional findings

- Near and middle cells generally supplied all 800 supported test samples.
- Far cells supplied only 568–632 supported test samples, corresponding to approximately 71–79% support. Calibration support in far cells was 564–631. Thus the far-cell 700-sample requirement failed for both estimators.
- Candidate showed confirmed over-coverage in action -1 / near (99.12%, 95% Wilson [98.20%, 99.58%]), action -0.5 / middle (97.00%, [95.57%, 97.98%]) and action +1 / near (97.50%, [96.17%, 98.38%]).
- Candidate showed confirmed under-coverage in action 0 / middle (70.37%, [67.12%, 73.44%]).
- Production showed confirmed over-coverage in action -1 / near (99.25%, [98.37%, 99.66%]) and action -0.5 / middle (95.63%, [93.98%, 96.84%]), and confirmed under-coverage in action 0 / middle (77.62%, [74.61%, 80.38%]).
- Several remaining cells were inconclusive because their Wilson intervals crossed the 87% or 93% boundaries.
- The two estimators had the same aggregate and per-cell support counts, so the current support envelope—not a candidate-only support regression—explains the far-region abstentions.

## Interpretation

E1.2.1 does not validate the current 15-cell conditional calibration. The new stratified sample reveals that a broad action × near/middle/far label is not sufficient: some cells are strongly conservative while another action-region cell materially under-covers. The E1.2 over-coverage finding was therefore not a stable global property; residual behaviour depends on the state distribution inside a coarse region.

The far-region issue is partly distinct: 21–29% of queried far-region states fall outside the frozen estimators' support envelope. Calibration cannot fix unsupported estimates. Those queries must remain unsupported/fallback cases and be evaluated separately from conditional coverage.

## Next step

Do not widen all intervals or change the frozen estimators. The next diagnostic should measure residuals against continuous goal radius, nearest-neighbour distance and effective local support inside each action-region cell. Use fresh calibration/validation/test partitions, and separate (a) calibration quality on supported queries from (b) support-envelope coverage. Only then choose a finer calibration partition or a continuous scale model. E2/E3 remain blocked.

No production estimator, planner, memory gate or action-selection behavior changed.
