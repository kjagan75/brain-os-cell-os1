# E2E-10.2 Results — Held-out Validation and Intervention Allocation

Status: implementation validated on CI run #49044425522; a final naming/documentation-only rerun is in progress.
Branch: `brain-os-e2e-10-2-validation`
PR: #131, draft, unmerged.
Base: `brain-os-e2e-10-hidden-variables` (E2E-10 v0.1).

## Held-out evaluation

- Training/reserved seed range: 1–20.
- Held-out evaluation seeds: 1001–1020; disjoint from the reserved range.
- 3 worlds × 2 missingness conditions × 20 held-out seeds = 120 cases.
- Each case receives 600 randomized intervention requests.
- Learner-input audit passed; hidden world labels, latent variables and oracle fields are not present in the learner-facing rows.
- Primary MCAR classification: 60/60 correct (100%); Wilson 95% interval 93.98%–100%.
- All six world/condition cells were 20/20 correct; per-cell Wilson 95% interval 83.89%–100%.
- Coverage: 60/60 answered (100%); selective accuracy 100%.
- ECE: 0.208415. This is poor confidence calibration and is not a passed calibration gate. Confidence scores remain heuristic and require redesign/calibration.
- The held-out evaluator has no fitted model or parameter tuning stage yet; seeds 1–20 are reserved/disjoint rather than consumed by a training routine. The current estimator is a direct difference-in-means calculation.

## Equal-budget intervention policy comparison

120 paired cases (3 worlds × 2 missingness conditions × 20 seeds), 600 intervention requests per case and policy. Total: 72,000 requests per policy.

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

Paired error difference is defined as random-policy absolute error minus adaptive-policy absolute error:
- Mean difference: -0.0178645.
- Approximate paired 95% normal interval: [-0.0218691, -0.0138599].
- Adaptive policy wins: 29/120.
- Random policy wins: 91/120.
- Ties: 0.

**Interpretation:** the adaptive policy selects the arm with fewer observed non-missing outcomes, using seeded random tie-breaks. It equalizes observed arm counts more closely, but its effect estimates were worse on this benchmark. Random allocation is the winner on mean absolute effect error. Preserve this negative result; do not claim an advantage for adaptive allocation.

This is a simple adaptive allocation heuristic, not Bayesian information-gain optimization. The paired interval is a normal approximation over 120 paired case-level differences. The benchmark remains synthetic, with two treatment levels, known simulator families, and value-dependent missingness. The learner's simple complete-case estimator is not corrected for non-random missingness.

## Evidence and CI

- CI run #49044425522: [GitHub Actions](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49044425522)
- Artifact: [E2E-10.2 evidence](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49044425522/artifacts/16646975302)
- Run passed unit/integration tests, original benchmark, held-out evaluation and artifact retention.
- Final cosmetic naming/test update is being re-run on the branch; no merge has occurred.

## Scope boundaries

No arbitrary latent-variable discovery, general causal reasoning, real-world validation, broad transfer or AGI claim. E2E-10 v0.1 code, docs and evidence remain unchanged; main is untouched.
