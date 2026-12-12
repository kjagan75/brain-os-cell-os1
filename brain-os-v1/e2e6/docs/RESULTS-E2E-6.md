# E2E-6 Results

## Initial validation attempt
The first exact-head GitHub Actions benchmark passed all five unit tests and both mean-error comparisons, but failed the predeclared per-seed consistency gate: information gain won on 12/20 seeds versus least-tested and 14/20 versus random. The initial result is retained in Actions history. This showed that greedy posterior selection needed a minimum coverage phase.

## Revised validated design
Added a five-observation-per-intervention coverage floor (45 transitions total) before switching to posterior information gain. This fixed exploration floor was then evaluated without changing the 20-seed protocol or the acceptance thresholds.

## Final exact-head GitHub Actions evidence
- Commit: `3af0f5118a68ba58c9bdbe69c91acb57179a5ed7`
- Workflow run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49040314494
- Automated tests: 5 passed, 0 failed.
- 20-seed benchmark: completed; all acceptance gates passed.
- Evidence artifact: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49040314494/artifacts/16644807615

## Results
| Observation budget | Information gain | Least-tested | Random |
|---:|---:|---:|---:|
| 50 | 0.019720 | 0.023210 | 0.020955 |
| 100 | 0.011900 | 0.013783 | 0.013142 |
| 200 | 0.007035 | 0.009563 | 0.008971 |
| 400 | 0.005109 | 0.007468 | 0.007252 |
| 600 | 0.003803 | 0.005412 | 0.005829 |

At 600 observations, information-gain coefficient RMSE was:
- 29.7% lower than least-tested scheduling.
- 34.8% lower than random exploration.

It won on 15/20 seeds versus least-tested and 16/20 versus random. All three acceptance gates passed.

## Interpretation and limits
The coverage floor plus posterior information-gain selection is a measurable improvement in this bounded linear world under the tested seeds and budget. This is not a proof of universal sample-efficiency superiority. The model family, observation-noise variance and action set are supplied; variables are directly observed. It does not establish general causal discovery, broad transfer or AGI.
