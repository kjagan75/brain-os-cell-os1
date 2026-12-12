# EHN-2 STDP Candidate Comparison Results

Date: 2026-12-11  
Execution: [BRAIN-OS Core and Experiment Validation run #353](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48899015836)  
Status: 660 matched runs completed; all tests passed.

## Method

- 20 seeds, 2,000 updates per run; 660 runs total.
- Three variants use identical event schedules and seeds:
  1. **Baseline:** unchanged EHN-1, A+=0.12, A−=0.05, existing coincident-event ordering.
  2. **Balanced rates:** A+=A−=0.05, existing coincident-event ordering.
  3. **Balanced-neutral coincidence:** A+=A−=0.05; coincident pre/post events update both traces but do not change weight.
- Patterns: correlated and anti-correlated pairs at delays 1, 2, 4, 8 and 16; independent 5% Bernoulli streams.
- Weight bounds [0, 2]; initial weight 0.1; trace decay 0.8.

## Results

| Variant | Pattern | Delay | Mean final weight | Mean weight | Mean saturation fraction |
|---|---|---:|---:|---:|---:|
| Baseline | Correlated | 1 | 2.0000 | 1.6319 | 0.5992 |
| Baseline | Correlated | 2 | 2.0000 | 1.5369 | 0.4887 |
| Baseline | Correlated | 4 | 2.0000 | 1.2705 | 0.2107 |
| Baseline | Correlated | 8 | 1.1048 | 0.6032 | 0.0000 |
| Baseline | Correlated | 16 | 0.2573 | 0.1782 | 0.0000 |
| Baseline | Anti-correlated | 1 | 0.0000 | 0.0022 | 0.9307 |
| Baseline | Anti-correlated | 2 | 0.0000 | 0.0028 | 0.8877 |
| Baseline | Anti-correlated | 4 | 0.0000 | 0.0046 | 0.8228 |
| Baseline | Anti-correlated | 8 | 0.0000 | 0.0120 | 0.6028 |
| Baseline | Anti-correlated | 16 | 0.0574 | 0.0788 | 0.0000 |
| Baseline | Independent | — | 1.8913 | 1.0864 | 0.0534 |
| Balanced rates | Correlated | 1 | 2.0000 | 1.1054 | 0.0533 |
| Balanced rates | Correlated | 2 | 1.6997 | 0.9059 | 0.0000 |
| Balanced rates | Correlated | 4 | 1.1233 | 0.6145 | 0.0000 |
| Balanced rates | Correlated | 8 | 0.5175 | 0.3091 | 0.0000 |
| Balanced rates | Correlated | 16 | 0.1588 | 0.1292 | 0.0000 |
| Balanced rates | Anti-correlated | 1 | 0.0000 | 0.0022 | 0.9307 |
| Balanced rates | Anti-correlated | 2 | 0.0000 | 0.0028 | 0.8877 |
| Balanced rates | Anti-correlated | 4 | 0.0000 | 0.0046 | 0.8228 |
| Balanced rates | Anti-correlated | 8 | 0.0000 | 0.0119 | 0.6188 |
| Balanced rates | Anti-correlated | 16 | 0.0412 | 0.0708 | 0.0000 |
| Balanced rates | Independent | — | 0.4052 | 0.2398 | 0.0098 |
| Balanced-neutral coincidence | Correlated | 1 | 2.0000 | 1.1054 | 0.0533 |
| Balanced-neutral coincidence | Correlated | 2 | 1.6997 | 0.9059 | 0.0000 |
| Balanced-neutral coincidence | Correlated | 4 | 1.1233 | 0.6145 | 0.0000 |
| Balanced-neutral coincidence | Correlated | 8 | 0.5175 | 0.3091 | 0.0000 |
| Balanced-neutral coincidence | Correlated | 16 | 0.1588 | 0.1292 | 0.0000 |
| Balanced-neutral coincidence | Anti-correlated | 1 | 0.0000 | 0.0022 | 0.9307 |
| Balanced-neutral coincidence | Anti-correlated | 2 | 0.0000 | 0.0028 | 0.8877 |
| Balanced-neutral coincidence | Anti-correlated | 4 | 0.0000 | 0.0046 | 0.8228 |
| Balanced-neutral coincidence | Anti-correlated | 8 | 0.0000 | 0.0119 | 0.6188 |
| Balanced-neutral coincidence | Anti-correlated | 16 | 0.0412 | 0.0708 | 0.0000 |
| Balanced-neutral coincidence | Independent | — | 0.1831 | 0.1368 | 0.0314 |

## Interpretation

- Balanced rates reduce independent-stream mean final weight from 1.8913 to 0.4052.
- Balanced rates plus neutral coincidence reduce it further to 0.1831, approximately 90.3% below the baseline.
- At one-step delay, the balanced-neutral candidate still yields correlated mean final weight 2.0 and anti-correlated 0.0. At delays 4 and 8, correlated weights remain above anti-correlated weights.
- The balanced-neutral candidate is promising, not approved. Its mean saturation fraction on independent activity is 0.0314 versus 0.0534 baseline; saturation remains possible.
- This is still one synthetic event family. Do not generalise to real neural learning.

## Next gate

Run a second held-out event-distribution experiment with independent activity rates of 1%, 5%, 10% and 20%, plus correlated/anti-correlated pairs at several delays. Compare baseline and balanced-neutral candidate on matched seeds. Require lower independent drift across rates and preserved timing discrimination before considering the candidate for integration.

EHN-1 remains unchanged.
