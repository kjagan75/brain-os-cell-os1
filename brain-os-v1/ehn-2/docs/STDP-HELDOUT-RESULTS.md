# EHN-2 STDP Held-Out Event-Distribution Results

Date: 2026-12-11  
Execution: [BRAIN-OS Core and Experiment Validation run #372](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48899661335)  
Status: 400 matched runs completed; full combined workflow passed.

## Method

- 20 seeds; 2,000 updates per run; 400 runs total.
- Compare unchanged EHN-1 baseline with balanced-neutral candidate.
- Independent Bernoulli event rates: 1%, 5%, 10%, 20% per channel.
- Correlated and anti-correlated paired inputs at delays 1, 4 and 8.
- All variants use matched seeds and event schedules.

## Measurements

| Variant | Pattern | Independent rate | Delay | Mean final weight | Mean weight | Mean saturation fraction |
|---|---|---:|---:|---:|---:|---:|
| Baseline | Independent | 1% | — | 0.2042 | 0.1487 | 0.0016 |
| Baseline | Independent | 5% | — | 1.8913 | 1.0864 | 0.0534 |
| Baseline | Independent | 10% | — | 1.9767 | 1.7313 | 0.3225 |
| Baseline | Independent | 20% | — | 1.9766 | 1.9025 | 0.4792 |
| Baseline | Correlated | — | 1 | 2.0000 | 1.6319 | 0.5992 |
| Baseline | Correlated | — | 4 | 2.0000 | 1.2705 | 0.2107 |
| Baseline | Correlated | — | 8 | 1.1048 | 0.6032 | 0.0000 |
| Baseline | Anti-correlated | — | 1 | 0.0000 | 0.0022 | 0.9307 |
| Baseline | Anti-correlated | — | 4 | 0.0000 | 0.0046 | 0.8228 |
| Baseline | Anti-correlated | — | 8 | 0.0000 | 0.0120 | 0.6028 |
| Balanced-neutral | Independent | 1% | — | 0.1136 | 0.1077 | 0.0040 |
| Balanced-neutral | Independent | 5% | — | 0.1831 | 0.1368 | 0.0314 |
| Balanced-neutral | Independent | 10% | — | 0.2967 | 0.1964 | 0.0401 |
| Balanced-neutral | Independent | 20% | — | 0.6039 | 0.4144 | 0.0235 |
| Balanced-neutral | Correlated | — | 1 | 2.0000 | 1.1054 | 0.0533 |
| Balanced-neutral | Correlated | — | 4 | 1.1233 | 0.6145 | 0.0000 |
| Balanced-neutral | Correlated | — | 8 | 0.5175 | 0.3091 | 0.0000 |
| Balanced-neutral | Anti-correlated | — | 1 | 0.0000 | 0.0022 | 0.9307 |
| Balanced-neutral | Anti-correlated | — | 4 | 0.0000 | 0.0046 | 0.8228 |
| Balanced-neutral | Anti-correlated | — | 8 | 0.0000 | 0.0119 | 0.6188 |

## Findings

1. Candidate independent-stream mean final weight is lower than baseline at every tested rate:
   - 1%: 0.1136 vs 0.2042
   - 5%: 0.1831 vs 1.8913
   - 10%: 0.2967 vs 1.9767
   - 20%: 0.6039 vs 1.9766
2. The candidate retains correlated > anti-correlated mean final weight at all tested delays (1, 4, 8).
3. At 20% independent activity, candidate mean final weight is 0.6039 versus baseline 1.9766; the reduction persists under heavier random activity.
4. This passes the predeclared synthetic distribution gate. It does not yet establish useful learning in a task with competing relevant and irrelevant inputs, nor generalisation beyond this setup.

## Decision

The balanced-neutral rule is eligible for a task-level test, not yet for integration. The EHN-1 baseline remains unchanged. The next task tests whether a synapse can learn a periodically paired relevant source while rejecting an independent distractor.
