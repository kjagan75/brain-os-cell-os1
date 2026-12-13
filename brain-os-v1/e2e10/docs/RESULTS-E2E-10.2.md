# E2E-10.2 Results — Held-out Validation and Equal-Budget Intervention Allocation

Status: exact-head CI passed; evidence artifact inspected.
Branch: `brain-os-e2e-10-2-validation`
PR: #131, draft, unmerged.
Base: `brain-os-e2e-10-hidden-variables` (E2E-10 v0.1).
Exact-head commit: `91ba89ec4ba71cb18dcf361779f639e3ee42d10b`.

## Held-out evaluation

- Training/reserved seed range: 1–20.
- Held-out evaluation seeds: 1001–1020; disjoint from the reserved range.
- 3 worlds × 2 missingness conditions × 20 held-out seeds = 120 cases.
- Each case receives 600 randomized intervention requests.
- Learner-input audit passed; hidden world labels, latent variables and oracle fields are not present in learner-facing rows.
- Primary MCAR classification: 60/60 correct (100%); Wilson 95% interval 93.98%–100%.
- All six world/condition cells were 20/20 correct; per-cell Wilson 95% interval 83.89%–100%.
- Coverage: 60/60 answered (100%); selective accuracy 100%.
- ECE: 0.208415. This is poor confidence calibration and is not a passed calibration gate. Confidence scores remain heuristic and require redesign/calibration.
- The held-out evaluator has no fitted model or parameter tuning stage yet; seeds 1–20 are reserved/disjoint rather than consumed by a training routine. The current estimator is a direct difference-in-means calculation.

## Equal-budget intervention policy comparison

This is a genuine sequential allocation-policy comparison, not a comparison of two estimators given different sample budgets:
- Random policy independently selects -1 or +1 with probability 0.5 at each request.
- Adaptive sample-balance policy selects the arm with fewer observed non-missing outcomes; ties are broken randomly.
- Both policies receive exactly 600 requests in every case. Missing outcomes still consume budget.
- Common random-number streams are paired by held-out seed, world, condition and step.
- 120 paired cases (3 worlds × 2 missingness conditions × 20 seeds), 600 requests per case and policy. Total: 72,000 requests per policy (144,000 combined).

| Metric | Random allocation | Adaptive sample-balance |
|---|---:|---:|
| Cases | 120 | 120 |
| Intervention requests | 72,000 | 72,000 |
| Classification accuracy | 100% | 100% |
| Wilson 95% interval | 96.90%–100% | 96.90%–100% |
| Coverage | 100% | 100% |
| Mean absolute effect error | 0.0116893 | 0.0295538 |
| Mean observed -1 arm outcomes | 261.775 | 262.558 |
| Mean observed +1 arm outcomes | 264.108 | 262.633 |

Mean absolute effect error by world and missingness condition (20 paired seeds per cell):

| World / condition | Random | Adaptive sample-balance |
|---|---:|---:|
| DIRECT / MCAR | 0.003562 | 0.012528 |
| DIRECT / value-dependent | 0.014904 | 0.056919 |
| LATENT_CONFOUNDING / MCAR | 0.013249 | 0.015748 |
| LATENT_CONFOUNDING / value-dependent | 0.013013 | 0.021574 |
| HIDDEN_MEDIATION / MCAR | 0.004357 | 0.021447 |
| HIDDEN_MEDIATION / value-dependent | 0.021050 | 0.049106 |

Random allocation has lower mean absolute effect error in all six cells.

Both policies classified all cases correctly, so classification accuracy does not distinguish them. Estimation error does:
- Paired mean error difference (random minus adaptive): -0.0178645.
- Paired seed-cluster 95% Student-t interval: [-0.0208100, -0.0149190], across 20 independent seed clusters (19 degrees of freedom). Each seed cluster averages its six world/condition paired differences.
- Adaptive allocation had lower error in 29/120 paired cases; random allocation had lower error in 91/120; ties: 0.
- Adaptive allocation equalized observed arm counts more closely, but its effect estimates were worse on this benchmark.

**Interpretation:** random allocation is the winner on mean absolute effect error for this benchmark. The negative result is retained. The adaptive policy is only a sample-balance heuristic; it is not Bayesian information-gain optimization, causal hypothesis selection, or a learned experiment planner. Do not claim an adaptive-policy advantage.

The learner's complete-case estimator is not corrected for value-dependent missingness. The benchmark remains synthetic, with two treatment levels and supplied simulator families. These results do not establish real-world robustness.

## Evidence and CI

- Exact-head CI run #49045887211: [GitHub Actions](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49045887211)
- Evidence artifact ID 16646738264: [E2E-10.2 evidence ZIP](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49045887211/artifacts/16646738264)
- Exact-head workflow passed unit/integration tests, original benchmark, held-out evaluation and artifact retention.
- 14 automated tests passed when independently rerun from the downloaded exact-head artifact under Node 22.
- The artifact's `held-out-validation.json` was inspected directly and reproduced locally.
- No merge has occurred.

## Scope boundaries

No arbitrary latent-variable discovery, general causal reasoning, real-world validation, broad transfer or AGI claim. E2E-10 v0.1 code, docs and evidence remain unchanged; main is untouched.
