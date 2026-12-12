# Persistent Adaptation — Results

## Validation
- Integrated workflow: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48876570588
- Result: all 16 experiment/test steps passed; workflow completed successfully.
- Seeds: 20; 700 regime-A training transitions; 400 regime-B adaptation transitions; 250 held-out transitions per regime.
- Learner state: one initialization from regime A; 400 sequential in-place updates; zero retained observation rows.

## Held-out new-regime prediction (MAE; lower is better)

| B observations | Frozen A model | Checkpoint refit | Persistent online |
|---:|---:|---:|---:|
| 50 | 0.06048 | 0.01532 | 0.05349 |
| 100 | 0.06048 | 0.00733 | 0.04782 |
| 200 | 0.06048 | 0.00536 | 0.03926 |
| 400 | 0.06048 | 0.00525 | 0.03244 |

Persistent online 95% CIs:
- 50: 0.05267–0.05432
- 100: 0.04698–0.04866
- 200: 0.03864–0.03987
- 400: 0.03181–0.03307

## Held-out old-regime retention (A MAE; lower is better)

| B observations | Persistent online | Checkpoint refit |
|---:|---:|---:|
| 50 | 0.01347 | 0.05790 |
| 100 | 0.01871 | 0.05778 |
| 200 | 0.02821 | 0.05789 |
| 400 | 0.04103 | 0.05788 |

Original A model before shift: 0.00516 MAE (95% CI 0.00514–0.00518).

## Interpretation
- The persistent learner improves on the frozen model as it receives B observations, but it is much slower than checkpoint refitting at learning the new regime. At 400 observations, persistent B MAE is 0.03244 versus 0.00525 for refitting.
- The persistent learner retains substantially more old-regime performance than checkpoint refitting. At 400 observations, A MAE is 0.04103 versus 0.05788 for refitting, although both are worse than the original 0.00516.
- This is a measurable stability–plasticity trade-off: gradual Oja subspace movement plus one-pass normalized-LMS updates preserves more old behaviour but adapts the new regime more slowly.
- The persistent learner did not meet the adaptation baseline. Do not describe it as a superior learner or as solving catastrophic forgetting.
- It is a conventional online Oja + normalized-LMS baseline in a controlled synthetic environment, not a novel BRAIN-OS learning principle or evidence of AGI.

## Next experiment
Improve adaptation without erasing old knowledge. Test a small replay-free dual-timescale or subspace-alignment approach against these fixed baselines, retaining the same seeds and held-out protocol. Keep the current implementation and its negative/partial result unchanged as a reference.
