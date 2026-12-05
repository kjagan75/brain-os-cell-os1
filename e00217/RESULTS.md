# E002.17 Results

## Execution status

- GitHub Actions run: [47578777558](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47578777558)
- Result: **success**
- E002.17 tests: **10 passed, 0 failed**
- E002.17 benchmark: completed for 25 paired seeds (17029–17053) in each of three environments.
- The full repository workflow also completed successfully, including the preceding experiment regression steps.

## Benchmark

Mean reward across 25 seeds (higher is better). All policies used the same configured per-cell budget ceiling.

| Environment | Random | Fixed exploration | UCB | Value of information | Cost-aware VOI | Thresholded VOI |
|---|---:|---:|---:|---:|---:|---:|
| Stationary | 0.19587 | 0.32426 | **0.35813** | 0.25479 | 0.14693 | 0.25480 |
| Context shift | 0.19597 | 0.32032 | **0.33065** | 0.27847 | 0.20712 | 0.27848 |
| High noise | 0.19587 | 0.32392 | **0.35772** | 0.25604 | 0.15700 | 0.25604 |

### Paired reward difference versus fixed exploration

| Environment | UCB | Value of information | Cost-aware VOI | Thresholded VOI |
|---|---:|---:|---:|---:|
| Stationary | +0.03386 | -0.06947 | -0.17733 | -0.06946 |
| Context shift | +0.01032 | -0.04185 | -0.11320 | -0.04185 |
| High noise | +0.03380 | -0.06788 | -0.16692 | -0.06788 |

Paired-difference standard deviations were small relative to these gaps (approximately 0.0006–0.0024), so the ordering was consistent across the tested seeds.

## Interpretation

1. **UCB was the strongest policy in all three environments.** It exceeded fixed exploration by 0.0103–0.0339 mean reward.
2. **The current VOI policy did not work well.** It scored 0.0419–0.0695 below fixed exploration in paired comparisons.
3. **Cost-aware VOI was the weakest learned policy.** It scored 0.1132–0.1773 below fixed exploration. The current cost adjustment appears to distort action selection rather than improve information efficiency.
4. **Thresholded VOI was effectively indistinguishable from ordinary VOI.** Its scores differ only in the fifth or sixth decimal place; the configured threshold rarely changed decisions in these benchmark conditions.
5. The benchmark does not support adopting the current VOI policy as the cells' default learning strategy. UCB is the best current baseline to carry forward.

## What this experiment establishes

This synthetic experiment compares six decision policies over five actions, three recurring contexts, finite per-cell budgets, and stationary, context-shift, and high-noise environments. It demonstrates that the implemented VOI heuristic can be measured and tested, but **does not demonstrate that it improves learning**.

The current VOI estimate is a Monte Carlo approximation/heuristic, not a fully derived exact expected value of sample information (EVSI). Results are limited to this model, configuration, and seed range; they are not evidence of biological equivalence, consciousness, or general intelligence.

## Recommended next step

For E002.18, retain UCB as the benchmark control and redesign information acquisition as a *selective experiment*: estimate whether a candidate observation could change the current best action, include the opportunity cost of delaying reward, and compare against UCB using matched budgets and paired seeds. Add diagnostics showing which observations actually changed the selected action. Do not tune the current VOI coefficients alone and treat that as a conceptual success.
