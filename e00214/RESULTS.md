# E002.14 — Stale Knowledge Detection and Self-Correction Results

**Full repository CI:** [47574725231](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47574725231) — successful.  
**E002.14 tests:** 12 passed.  
**Benchmark:** 25 deterministic seeds (14029–14053), 100 cells, 360 epochs, six recurring context windows.

## Results by environment

Mean expected reward; higher is better.

| Environment | Random | Local UCB | Blind retention | Surprise revalidation |
|---|---:|---:|---:|---:|
| Stationary | 0.16493 | 0.18899 | **0.27778** | **0.27778** |
| Drifting | 0.16497 | 0.19408 | 0.17144 | **0.25548** |
| Drifting + misleading early evidence | 0.16497 | 0.19403 | 0.17030 | **0.25464** |

## Paired differences versus local UCB

| Environment | Blind retention | Surprise revalidation |
|---|---:|---:|
| Stationary | +0.08880 | +0.08880 |
| Drifting | -0.02263 | +0.06140 |
| Drifting + misleading evidence | -0.02373 | +0.06060 |

Paired-difference standard deviations were approximately 0.0004–0.0015 across these conditions and seeds.

## Self-correction metrics

| Metric (25-seed mean) | Stationary | Drifting | Drifting + misleading |
|---|---:|---:|---:|
| Surprise revalidations / invalidations | 0 | 298.76 | 298.92 |
| Stale action uses, blind retention | 7,790.52 | 17,741.44 | 17,780.24 |
| Stale action uses, surprise revalidation | 0 | 0 | 0 |
| Mean detection offset in changed context | 0 | 2.02 | 2.02 |
| False alarms | 0 | 0 | 0 |

In the drifting + misleading environment, surprise revalidation accepted about 597 knowledge hypotheses per run and achieved approximately 99.89% accuracy against the simulator's hidden best action. This oracle comparison is for evaluation only; cells do not receive the correct action.

## Interpretation

1. **Retaining knowledge is valuable when the world stays stable.** In the stationary environment, blind retention and surprise revalidation both scored 0.27778, with no unnecessary invalidations.
2. **Blind retention becomes harmful when conditions change.** In the drifting environment it scored 0.17144, below local UCB at 0.19408. It accumulated over 17,700 stale action uses per run.
3. **Prediction-error monitoring enabled self-correction.** Surprise revalidation detected drift after an average offset of about two epochs, invalidated the stale knowledge and relearned. It scored 0.25548 in the drifting environment.
4. **The same mechanism handled misleading early evidence.** With a temporary early bias added to action 0, surprise revalidation scored 0.25464, while blind retention fell to 0.17030.
5. **No false alarms appeared in the stationary control.** The configured threshold avoided invalidation when the environment remained unchanged.

## Decision

The preferred knowledge lifecycle is not permanent retention and not indiscriminate forgetting. It is:

**Acquire → test → retain → monitor prediction error → challenge stale knowledge → relearn when evidence warrants it.**

Keep surprise-based revalidation in the research architecture, with thresholds treated as environment-dependent parameters rather than universal constants.

## Next experiment: E002.15

Introduce multiple competing hypotheses, uncertainty-aware evidence, and confidence calibration. Test whether a cell can distinguish a genuine environmental shift from random noise, and whether it can selectively revisit only the affected part of its knowledge store.

## Limits

This is a synthetic contextual bandit with three recurring contexts and deliberately structured reward drift. The shift is relatively easy to detect because the changed mapping produces a large prediction error. The simulator knows the true best action only to score the experiment. These results do not demonstrate biological equivalence, consciousness or general intelligence.
