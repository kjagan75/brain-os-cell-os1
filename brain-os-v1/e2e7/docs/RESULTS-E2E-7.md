# E2E-7 Results

## Exact-head validation
- Branch: `brain-os-e2e-7-nonlinear-mechanisms`
- Pull request: #126 (draft, unmerged; targets E2E-6, not main)
- Validated implementation commit: `4bab02d7ba00bca7e3a899d2c829571942366830`
- GitHub Actions run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49040817449
- Automated tests: 5 passed, 0 failed.
- 20-seed benchmark: completed.
- Evidence artifact: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49040817449/artifacts/16644937517

## Aggregate results

| Measure | E2E-7 result |
|---|---:|
| Independent seeds | 20 |
| Training observations per policy | 500 |
| Nonlinear learner held-out MAE | 0.005068716 |
| Random-intervention nonlinear MAE | 0.005068049 |
| Linear-only held-out MAE | 0.057604381 |
| Nonlinear mechanism support F1 | 1.000 |
| Warm-start post-shift MAE | 0.005262883 |
| Cold-start post-shift MAE | 0.005262887 |
| Nonlinear policy wins vs random | 9/20 |
| Warm-start wins vs cold-start | 11/20 |

The nonlinear learner reduced held-out MAE by 91.2% relative to the linear-only control and recovered the benchmark's active candidate terms with mean F1 1.0.

## Acceptance gates

| Gate | Outcome | Evidence |
|---|---|---|
| Nonlinear MAE at least 20% below linear-only | PASS | 91.2% lower |
| Active mechanism F1 at least 0.75 | PASS | 1.000 |
| Information-gain policy beats random intervention | FAIL | 0.005068716 vs 0.005068049; 9/20 per-seed wins |
| Warm-start beats cold-start after mechanism shift | PASS, negligible margin | 0.005262883 vs 0.005262887; only 11/20 per-seed wins |

Overall: 3 of 4 scientific acceptance gates passed. The warm-start mean advantage is effectively zero and should not be interpreted as a meaningful adaptation benefit. The information-gain selector did not improve held-out prediction over random intervention in this world.

## Protocol correction
The first benchmark attempt used different adaptation covariance and forgetting settings for warm and cold learners, making that comparison unfair. The comparison was corrected so both learners use the same covariance and forgetting factor. The corrected run above is the result to use. The initial run and its evidence remain in Actions history.

The workflow was also corrected to retain the per-seed artifact even when a scientific gate fails. The benchmark now reports results independently from the gate-enforcement step.

## Interpretation
This is a positive bounded demonstration that a generic polynomial candidate family plus online regression can recover the hidden nonlinear terms in a small, directly observed synthetic world. It is not evidence that the system invented the candidate family or can discover arbitrary mechanisms.

The failed information-gain comparison is important: the E2E-6 selector did not show an advantage over random interventions for this particular nonlinear objective. The warm-start result is too small to support a useful continual-learning claim.

## Limitations and next experiment
- The state variables are directly observed; hidden sensor remapping is not tested.
- The generic polynomial dictionary is supplied by the experiment.
- The world is low-dimensional and generated from a known polynomial family.
- The mechanism-shift result is effectively tied.
- CPU/RAM/energy profiling is not yet included.
- No broad transfer, open-ended causal discovery, or AGI capability is established.

Next: keep E2E-7 as a documented partial success, then design a distinct E2E-7.1 experiment that tests intervention selection on a genuinely discriminative nonlinear objective and tests retention with a meaningful predeclared effect size. Do not alter the current E2E-7 thresholds or overwrite these results.
