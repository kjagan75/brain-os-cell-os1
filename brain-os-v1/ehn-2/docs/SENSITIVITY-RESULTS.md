# EHN-2 Sensitivity Results

Date: 2026-12-11  
Execution: [BRAIN-OS Core and Experiment Validation run #305](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48897390547)  
Source: `src/sensitivity-sweep.mjs`  
Status: 30 deterministic scenarios completed; 0 automated envelope/invariant failures.

## Method and scope

- 30 one-factor scenarios, 2,400 steps per scenario.
- Input is a deterministic nonnegative pulse train in [0, 2], starting with membrane potential and adaptation at zero; reset potential is zero.
- Nominal parameters: leak 0.8, threshold 1, adaptation decay 0.9, adaptation increment 0.05, refractory steps 1, A+ 0.12, A− 0.05, trace decay 0.8.
- Each parameter row changes only the named parameter from nominal. Event interval and input amplitude change the stimulus schedule.
- Synaptic pre/post events use a deterministic phase-offset pulse train.
- The resource probe uses in-memory neuron/synapse objects, not SQLite or the event-logging network wrapper.

## Parameter measurements

| Parameter | Value | Spike rate | Mean V | Max absolute V | Mean adaptation | Max adaptation | Mean weight | Min weight | Max weight | Final weight | Saturation fraction | Mean trace mass | Max trace |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| leak | 0.5 | 0.0838 | 0.2580 | 0.9887 | 0.0417 | 0.0715 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| leak | 0.8 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| leak | 0.95 | 0.1250 | 0.3029 | 0.8845 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| threshold | 0.5 | 0.2500 | -0.0880 | 0.2224 | 0.1246 | 0.1454 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| threshold | 1 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| threshold | 1.5 | 0.0625 | 0.6279 | 1.4748 | 0.0311 | 0.0614 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| adaptationDecay | 0.5 | 0.1250 | 0.3484 | 0.9677 | 0.0125 | 0.0502 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| adaptationDecay | 0.9 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| adaptationDecay | 0.98 | 0.0575 | 0.2940 | 0.9986 | 0.1413 | 0.1717 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| adaptationIncrement | 0.01 | 0.1250 | 0.3441 | 0.9805 | 0.0125 | 0.0176 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| adaptationIncrement | 0.05 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| adaptationIncrement | 0.2 | 0.0833 | 0.1147 | 0.9262 | 0.1663 | 0.2787 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| refractorySteps | 0 | 0.1250 | 0.2011 | 0.8768 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| refractorySteps | 1 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| refractorySteps | 4 | 0.0833 | 0.1877 | 0.9191 | 0.0416 | 0.0697 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| aPlus | 0.02 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 0.0113 | 0.0000 | 0.1128 | 0.0217 | 0.4967 | 2.4963 | 1.6938 |
| aPlus | 0.12 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| aPlus | 0.3 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9605 | 0.1000 | 2.0000 | 2.0000 | 0.4942 | 2.4963 | 1.6938 |
| aMinus | 0.01 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9675 | 0.1000 | 2.0000 | 2.0000 | 0.4867 | 2.4963 | 1.6938 |
| aMinus | 0.05 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| aMinus | 0.2 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 0.0652 | 0.0000 | 0.1768 | 0.1301 | 0.4983 | 2.4963 | 1.6938 |
| traceDecay | 0.2 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 0.9423 | 0.1000 | 1.7847 | 1.7847 | 0.0000 | 0.6250 | 1.0016 |
| traceDecay | 0.8 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| traceDecay | 0.98 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.6839 | 0.1000 | 2.0000 | 2.0000 | 0.4942 | 24.4947 | 12.8813 |
| eventInterval | 1 | 0.3333 | 0.2782 | 0.9550 | 0.1661 | 0.1845 | 1.9969 | 0.2200 | 2.0000 | 2.0000 | 0.9971 | 9.9833 | 5.0000 |
| eventInterval | 4 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| eventInterval | 12 | 0.0417 | 0.1097 | 0.8974 | 0.0208 | 0.0543 | 1.5410 | 0.1000 | 2.0000 | 2.0000 | 0.2625 | 0.8326 | 1.0738 |
| inputAmplitude | 0.25 | 0.0000 | 0.3121 | 0.4234 | 0.0000 | 0.0000 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| inputAmplitude | 1 | 0.1250 | 0.2443 | 0.9023 | 0.0623 | 0.0878 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |
| inputAmplitude | 2 | 0.2500 | -0.0880 | 0.2224 | 0.1246 | 0.1454 | 1.9334 | 0.1000 | 2.0000 | 2.0000 | 0.4792 | 2.4963 | 1.6938 |

## Resource probe

| Neuron-synapse pairs | Ticks | Elapsed ms | Process heap delta bytes |
|---:|---:|---:|---:|
| 10 | 1200 | 0.878 | 298048 |
| 100 | 1200 | 2.920 | 118376 |
| 500 | 1200 | 6.504 | 28096 |

Heap deltas are noisy and non-monotonic, so they are not per-object memory estimates. Timing is a hosted-CI observation, not a local-PC performance promise.

## Findings

1. **Firing rate is sensitive to threshold, input amplitude, event spacing and adaptation.** In this stimulus, raising threshold from 0.5 to 1.5 moves the firing rate from 25% to 6.25%; raising adaptation decay to 0.98 reduces it from 12.5% to 5.75%.
2. **The default STDP rule has positive drift for this repeatedly causal timing pattern.** At nominal A+=0.12, A−=0.05 and trace decay 0.8, weight reaches the upper bound and spends 47.92% of updates at a bound. With event interval 1, the saturation fraction is 99.71%.
3. **Trace retention strongly affects eligibility duration.** Maximum trace grows from about 1.00 at decay 0.2 to 12.88 at decay 0.98. This increases the time over which prior events affect later updates.
4. **Resource timing grows with tested object count, but heap deltas cannot support memory scaling claims.** A better controlled memory measurement is required before making home-machine sizing claims.

## Correct mathematical envelope

The sweep's maximum leak is 0.95, maximum input is 2, maximum adaptation increment is 0.2 and maximum adaptation decay is 0.98. With nonnegative initial adaptation and reset potential 0:

- adaptation is bounded by 0.2/(1−0.98)=10;
- the positive potential bound is 2/(1−0.95)=40;
- the conservative negative potential bound is −10/(1−0.95)=−200;
- therefore the conservative absolute-potential bound is 200.

The signed mean potential can be negative because adaptation is subtracted from the integrated membrane value. This finite-envelope result does not imply stability for arbitrary initial states, inputs or parameter values.

## Next experiment

Before adding any mechanism, test STDP under matched correlated, anti-correlated and independent spike trains with several event separations. Measure whether the current rule can preserve distinct association strengths or whether both useful and irrelevant synapses drift to their bounds. Only then consider a minimal EHN-2-only stabilisation candidate (for example, bounded weight normalisation or a controlled decay term) and compare it with the unchanged EHN-1 rule on held-out association discrimination.

No EHN-1 source was changed. No new neuron type is approved by these results.
