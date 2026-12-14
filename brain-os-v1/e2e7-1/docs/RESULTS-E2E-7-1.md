# E2E-7.1 Results

## Exact-head validation
- Branch: `brain-os-e2e-7-1-discriminative-learning`
- Pull request: #127 (draft, unmerged; targets E2E-7)
- Validated implementation commit: `124df0f307b52da61a31eda32d242dde784bdc09`
- GitHub Actions run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49041371896
- Automated tests: 5 passed, 0 failed.
- Benchmark: completed across 60 balanced identification trials and 20 retention trials.
- Evidence artifact: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49041371896/artifacts/16645406711

## Experiment A — discriminative mechanism identification

The hidden mechanism is one of three functions:
`y = c(1 - x^2)`, where `c` is -1, 0, or +1. The candidate family is known; the active coefficient is hidden. The learner chooses intervention x from -1, 0, +1 and receives a noisy response. Only x=0 distinguishes the three candidate mechanisms; x=-1 and x=+1 produce the same response for all candidates.

| Measure | Information gain | Random |
|---|---:|---:|
| Balanced trials | 60 | 60 |
| One-observation identification accuracy | 100.0% | 51.67% |
| Mean posterior confidence (IG) | 99.999998% | — |

Information gain improved accuracy by 48.33 percentage points over random, exceeding the predeclared 15-point gate. This is a deliberately discriminative one-step test, not evidence that information gain always wins in arbitrary environments.

## Experiment B — selective retention after local mechanism shift

Two independent output mechanisms were learned. One remained unchanged; the other changed. The selective strategy preserved the stable model and reset only the changed model. The global-reset strategy reset both. Both received identical noisy post-shift observations.

| Measure | Selective retention | Global reset |
|---|---:|---:|
| Stable-output held-out MAE | 0.000000077 | 0.004739303 |
| Changed-output held-out MAE | 0.004888503 | 0.004888503 |

Selective retention reduced stable-output MAE by 99.998% relative to global reset. Both strategies adapted the changed mechanism to MAE below 0.03. Results averaged across 20 deterministic trials.

## Predeclared acceptance gates

| Gate | Result |
|---|---|
| Information gain lift at least 15 percentage points | PASS — 48.33 points |
| Information gain accuracy at least 80% | PASS — 100% |
| Selective stable-output MAE at least 50% lower | PASS — 99.998% |
| Both strategies adapt changed mechanism to MAE below 0.03 | PASS — both 0.00489 |
| Automated tests pass and evidence retained | PASS — 5 tests, artifact saved |

All four scientific gates and the test/evidence gate passed.

## Interpretation and limitations

This validates two narrow capabilities in controlled settings:
1. Bayesian information-gain selection can choose a uniquely diagnostic intervention when the candidate mechanisms and intervention set are declared.
2. Selective model retention can preserve an unchanged independent mechanism while relearning a changed one, avoiding unnecessary global reset.

The experiments use a finite, supplied hypothesis family, directly observed inputs and outputs, independent output models, and deterministic synthetic worlds with bounded observation noise. They do not establish open-ended causal discovery, automatic discovery of arbitrary candidate spaces, entangled/shared-memory retention, broad transfer, or AGI.

## Next step
Keep E2E-7.1 as a positive isolated result. The next meaningful challenge should combine the two capabilities in a coupled environment where mechanisms share variables and only some causal pathways change, testing whether the learner can localize change without being told which mechanism changed.
