# EHN-2 STDP Discrimination Results

Date: 2026-12-11  
Execution: [BRAIN-OS Core and Experiment Validation run #333](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48898322577)  
Implementation: `src/stdp-discrimination.mjs`  
Status: 220 runs completed; all bounds and discrimination tests passed.

## Method

- 20 deterministic seeds; 2,000 updates per run.
- Correlated: presynaptic event precedes postsynaptic event by the listed delay.
- Anti-correlated: postsynaptic event precedes presynaptic event by the listed delay.
- Independent: independently seeded Bernoulli spike trains at 5% per channel.
- Delays: 1, 2, 4, 8 and 16 simulation steps.
- Every run starts from weight 0.1 with bounds [0, 2], A+=0.12, A−=0.05 and trace decay 0.8.
- EHN-1 `PlasticSynapse` is used unchanged.

## Measurements

| Pattern | Delay | Seeds | Mean final weight | Mean weight | Mean saturation fraction | Mean net change | Final-weight range |
|---|---:|---:|---:|---:|---:|---:|---:|
| Correlated | 1 | 20 | 2.0000 | 1.6319 | 0.5992 | 1.9000 | 2.0000–2.0000 |
| Correlated | 2 | 20 | 2.0000 | 1.5369 | 0.4887 | 1.9000 | 2.0000–2.0000 |
| Correlated | 4 | 20 | 2.0000 | 1.2705 | 0.2107 | 1.9000 | 2.0000–2.0000 |
| Correlated | 8 | 20 | 1.1048 | 0.6032 | 0.0000 | 1.0048 | 1.1048–1.1048 |
| Correlated | 16 | 20 | 0.2573 | 0.1782 | 0.0000 | 0.1573 | 0.2573–0.2573 |
| Anti-correlated | 1 | 20 | 0.0000 | 0.0022 | 0.9307 | -0.1000 | 0.0000–0.0000 |
| Anti-correlated | 2 | 20 | 0.0000 | 0.0028 | 0.8877 | -0.1000 | 0.0000–0.0000 |
| Anti-correlated | 4 | 20 | 0.0000 | 0.0046 | 0.8228 | -0.1000 | 0.0000–0.0000 |
| Anti-correlated | 8 | 20 | 0.0000 | 0.0120 | 0.6028 | -0.1000 | 0.0000–0.0000 |
| Anti-correlated | 16 | 20 | 0.0574 | 0.0788 | 0.0000 | -0.0426 | 0.0574–0.0574 |
| Independent | — | 20 | 1.8913 | 1.0864 | 0.0534 | 1.7913 | 1.4421–2.0000 |

## Findings

1. **Causal and anti-causal sequences are separable.** At short delays, correlated pairs potentiate and anti-correlated pairs depress, with the expected direction across all seeds.
2. **The current default rule is insufficiently selective.** Independent 5% activity reaches mean final weight 1.8913, near the upper bound, despite having no intentionally paired timing relationship.
3. **The potentiation/depression imbalance is a likely contributor.** Defaults use A+=0.12 and A−=0.05. The implementation also gives a coincident pre/post event a positive A+ update because the presynaptic trace is incremented before the postsynaptic update.
4. **This does not prove that independent activity always saturates.** It is one defined synthetic null pattern at one event rate and finite duration. Other rates and event distributions must be tested before broad conclusions.

## Next controlled comparison

Test three EHN-2-only rule variants against the unchanged EHN-1 baseline on identical seeds and event schedules:

- baseline: A+=0.12, A−=0.05, current coincident-event ordering;
- balanced rates: A+=A−=0.05, current coincident-event ordering;
- balanced + neutral coincidence: A+=A−=0.05, with coincident pre/post events updating traces but not changing weight.

The candidate must reduce independent-stream drift while preserving the sign and useful magnitude of correlated-versus-anti-correlated discrimination. Do not change EHN-1 or promote a candidate unless the matched comparison supports it.
