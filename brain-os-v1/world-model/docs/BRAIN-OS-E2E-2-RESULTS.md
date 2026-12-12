# BRAIN-OS E2E-2 — Results

**Status: SCIENTIFIC ACCEPTANCE FAILED.** The end-to-end runner executed successfully, but the frozen adaptation criterion was not met. Preserve this negative result; do not tune against these seeds.

**Protocol:** [E2E-2 validation protocol](BRAIN-OS-E2E-2-VALIDATION-PROTOCOL.md)  
**Code:** isolated branch `brain-os-e2e-2-representation-adaptation`  
**Learner:** unchanged CLM v0.1.1 `OnlineFeatureDiscovery`  
**Runtime:** Node.js v22.16.0, local Linux execution environment  
**Confirmatory seeds:** 4101–4120 (20 total)

## 1. Acceptance outcome

| Predeclared criterion | Measured result | Outcome |
|---|---:|---|
| 4/4 held-out decisions on every seed | Mean 2.55/4; only 7/20 seeds reached 4/4 | **Fail** |
| No-adaptation control below 4/4 on every seed | All 20 below 4/4 | Pass |
| Exact SQLite prediction recovery on every seed | 20/20; max absolute difference 0 | Pass |
| No held-out feedback | Held-out labels used only by evaluator | Pass |
| Frozen learner; no learner implementation changes | CLM v0.1.1 reused unchanged | Pass |

Accuracy distribution across 20 seeds:
- 0/4 correct: 2 seeds
- 1/4 correct: 4 seeds
- 2/4 correct: 2 seeds
- 3/4 correct: 5 seeds
- 4/4 correct: 7 seeds

The result is a reproducible partial adaptation signal, not a pass.

## 2A. Per-seed confirmatory outcomes

| Seed | Held-out decisions | Held-out MAE | No-adaptation decisions | Restart max difference |
|---:|---:|---:|---:|---:|
| 4101 | 1/4 | 0.644107 | 2/4 | 0 |
| 4102 | 2/4 | 0.875295 | 2/4 | 0 |
| 4103 | 0/4 | 1.023684 | 0/4 | 0 |
| 4104 | 4/4 | 0.000001 | 2/4 | 0 |
| 4105 | 1/4 | 0.644107 | 2/4 | 0 |
| 4106 | 1/4 | 0.644107 | 2/4 | 0 |
| 4107 | 4/4 | 0.270723 | 2/4 | 0 |
| 4108 | 4/4 | 0.000001 | 2/4 | 0 |
| 4109 | 4/4 | 0.000001 | 2/4 | 0 |
| 4110 | 4/4 | 0.256096 | 2/4 | 0 |
| 4111 | 4/4 | 0.000001 | 2/4 | 0 |
| 4112 | 0/4 | 1.032602 | 0/4 | 0 |
| 4113 | 3/4 | 0.593043 | 2/4 | 0 |
| 4114 | 3/4 | 0.341298 | 2/4 | 0 |
| 4115 | 4/4 | 0.210000 | 2/4 | 0 |
| 4116 | 2/4 | 0.704510 | 2/4 | 0 |
| 4117 | 1/4 | 0.623281 | 0/4 | 0 |
| 4118 | 3/4 | 0.523169 | 2/4 | 0 |
| 4119 | 3/4 | 0.322831 | 2/4 | 0 |
| 4120 | 3/4 | 0.303422 | 2/4 | 0 |

## 2. Aggregate measurements

| Measure | Mean / result |
|---|---:|
| Adapted held-out decision accuracy | 0.6375 (51/80 decisions) |
| Adapted held-out MAE | 0.450614 |
| No-adaptation held-out accuracy | 0.4250 |
| Always-interact / always-wait accuracy | 0.5000 / 0.5000 |
| No-adaptation held-out MAE | 0.5749999 |
| Linear-only held-out MAE | 0.500000 |
| Shuffled-outcome linear control MAE | 0.505775 |
| Selected feature count | 13.55 |
| Updates per seed | 400 (240 Stage A + 160 Stage B) |
| Exact restart recovery | 20/20; max difference 0 |
| SQLite database size | 16,384 bytes per seed |
| Stage-B + persistence + controls elapsed time | mean 18.36 ms; median 16.34 ms; range 13.83–35.31 ms |
| CPU user time | mean 15.95 ms per seed |
| CPU system time | mean 1.51 ms per seed |

Timing is from one local execution and is not a home-machine guarantee. Heap deltas were noisy and affected by garbage collection, so they are not used as an acceptance measure.

## 3. Interpretation

The changed channel arrangement was consequential: the no-adaptation learner averaged 42.5% held-out accuracy. Feedback in the new arrangement improved mean decision accuracy to 63.75% and reduced MAE from 0.5750 to 0.4506. SQLite recovery was exact for all seeds.

However, only 7 of 20 channel permutations achieved perfect held-out decisions. The learner therefore does not yet adapt robustly to arbitrary channel permutations. The fixed greedy feature-selection procedure appears sensitive to which interaction terms are selected and retained under the combined Stage-A/Stage-B statistics. The experiment does not justify changing the learner and reusing these same confirmatory seeds.

The result supports a narrower claim: the existing learner can sometimes adapt to a changed channel arrangement from feedback, while retaining and restoring its model. It does not support robust autonomous representation adaptation.

## 4. Next step

Keep this E2E-2 implementation and result frozen. Start a separately versioned E2E-2.1 development experiment to investigate feature-selection stability and interference between old and new channel mappings. Use development-only seeds to design the method, then write a new validation protocol and use fresh confirmatory seeds. Do not modify E2E-1 or overwrite this result.
