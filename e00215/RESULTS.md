# E002.15 — Competing Hypotheses, Confidence Calibration and Selective Revalidation Results

**Full repository CI:** [47576659347](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47576659347) — successful.  
**E002.15 tests:** 14 passed.  
**Benchmark:** 25 deterministic seeds (15029–15053), 100 cells, 360 epochs, five environments and five conditions.

## Mean expected reward

Higher is better. All conditions use paired seeds and identical environment definitions.

| Environment | Random | Local UCB | Blind memory | Selective revalidation | Always relearn |
|---|---:|---:|---:|---:|---:|
| Stationary | 0.16515 | 0.18943 | 0.23991 | **0.23991** | 0.18258 |
| Noisy stationary | 0.16515 | 0.18819 | **0.23852** | 0.23827 | 0.18163 |
| Global shift | 0.16513 | **0.18595** | 0.13306 | 0.17728 | 0.18257 |
| Isolated context shift | 0.16512 | 0.18839 | 0.20483 | **0.21922** | 0.18263 |
| Transient noise | 0.16515 | 0.18935 | 0.23991 | 0.23990 | 0.18252 |

## Paired difference versus local UCB

| Environment | Blind memory | Selective revalidation |
|---|---:|---:|
| Stationary | +0.05048 | +0.05048 |
| Noisy stationary | +0.05033 | +0.05008 |
| Global shift | -0.05289 | -0.00867 |
| Isolated context shift | +0.01644 | +0.03083 |
| Transient noise | +0.05056 | +0.05054 |

Paired-difference standard deviations for selective revalidation ranged from approximately 0.00013 to 0.00047 across the five environments.

## Detection and selectivity

| Environment | Detections / 100-cell run | False alarms | Context resets | Mean detection offset |
|---|---:|---:|---:|---:|
| Stationary | 0.00 | 0.00 | 0.00 | — |
| Noisy stationary | 2.92 | 2.92 | 2.92 | 29.91 |
| Global shift | 300.00 | 0.00 | 300.00 | 5.07 |
| Isolated context shift | 100.00 | 0.00 | 100.00 | 5.07 |
| Transient noise | 0.08 | 0.08 | 0.08 | 0.64 |

Detection offset is measured within the affected 60-epoch context window. Global change caused one reset per cell per context; isolated change caused one reset per cell in the affected context only. Unaffected contexts were retained.

## Confidence calibration

| Environment | Mean predicted confidence | Observed best-action accuracy | Expected calibration error |
|---|---:|---:|---:|
| Stationary | 98.91% | 99.44% | 0.0071 |
| Noisy stationary | 98.26% | 93.77% | 0.0479 |
| Global shift | 98.90% | 99.46% | 0.0068 |
| Isolated context shift | 98.92% | 99.44% | 0.0068 |
| Transient noise | 98.91% | 99.44% | 0.0071 |

The confidence proxy is well aligned in the lower-noise environments but overconfident under persistent high observation noise. This is a useful failure signal, not a reason to treat the current confidence value as a calibrated probability.

## Interpretation

1. **Memory pays off when contexts recur unchanged.** Blind retention and selective revalidation both score about 0.240 in the stationary environment, materially above local UCB (0.189).
2. **The detector distinguishes persistent change from a short noise burst reasonably well.** It detects global and isolated changes after about five epochs on average, with no false alarms in those shift environments. Temporary noise caused 0.08 false detections per 100-cell run.
3. **Selective revision preserves unaffected knowledge.** In the isolated-shift environment, it resets 100 context memories per run rather than all 300. It scores 0.2192, above blind retention (0.2048) and local UCB (0.1884).
4. **Global change remains harder.** Selective revalidation improves substantially over blind memory (0.1773 versus 0.1331), but remains below local UCB (0.1860) and always-relearn (0.1826). The detector's delay and relearning cost matter when every context changes.
5. **Noise weakens confidence calibration.** Under noisy stationary observations, the model predicts 98.3% confidence while observed best-action accuracy is 93.8%. Confidence needs uncertainty calibration that adapts to changing noise levels.

## Decision

Keep selective revalidation as a promising memory-management mechanism, particularly when changes are localized. Do not make its current detector or confidence estimate universal defaults yet.

The next improvement should combine:
- explicit uncertainty estimates per action and context;
- noise-adaptive confidence calibration;
- a distinction between a context-local change and a population-wide change;
- selective testing of the leading and runner-up hypotheses before discarding retained knowledge.

## Next experiment: E002.16

Test whether cells can actively decide *when more evidence is worth acquiring*: allocate a limited exploration budget to uncertain hypotheses, choose the most informative action, and stop testing when confidence is sufficient or the expected value of more evidence is too low. Compare fixed exploration, uncertainty-driven exploration and information-gain-based exploration under the same interaction budget.

## Limits

This is a synthetic contextual bandit with five actions, three recurring contexts and controlled reward shifts/noise. The confidence score is a normal-approximation proxy, and the change detector is a block-residual cumulative heuristic rather than a formal sequential test. The simulator uses oracle knowledge only for evaluation. This experiment does not demonstrate biological equivalence, consciousness or general intelligence.
