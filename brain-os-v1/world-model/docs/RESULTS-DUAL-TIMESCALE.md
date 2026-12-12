# Dual-Timescale Adaptation — Results

## Validation
- Integrated CI: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48877322564
- All workflow steps passed, including dual-timescale unit tests and 20-seed benchmark.
- 20 seeds; 700 A training transitions; 400 sequential B updates; 250 held-out transitions per regime.
- Fast learner performs 400 updates with zero retained observation rows. Slow A representation and readout are unchanged.

## Held-out B prediction (MAE; lower is better)

| B observations | Frozen A | Checkpoint refit | Persistent Oja | Dual-timescale |
|---:|---:|---:|---:|---:|
| 50 | 0.06048 | 0.01532 | 0.05349 | 0.04102 |
| 100 | 0.06048 | 0.00733 | 0.04782 | 0.03520 |
| 200 | 0.06048 | 0.00536 | 0.03926 | 0.03073 |
| 400 | 0.06048 | 0.00525 | 0.03244 | 0.02995 |

Dual B 95% CIs:
- 50: 0.03888–0.04315
- 100: 0.03399–0.03640
- 200: 0.02965–0.03182
- 400: 0.02863–0.03128

## Held-out A retention

| B observations | Original A model | Persistent Oja | Dual-timescale | Checkpoint refit |
|---:|---:|---:|---:|---:|
| Before shift | 0.00516 | 0.00516 | 0.00516 | 0.00516 |
| 50 | — | 0.01347 | 0.00527 | 0.05790 |
| 100 | — | 0.01871 | 0.00530 | 0.05778 |
| 200 | — | 0.02821 | 0.00533 | 0.05789 |
| 400 | — | 0.04103 | 0.00533 | 0.05788 |

Dual A MAE at 400: 0.00533 (95% CI 0.00525–0.00541), close to original 0.00516 (95% CI 0.00514–0.00518).

## Gate diagnostic
Mean fast-path gate activation across held-out inputs:
- Regime A: 0.00377
- Regime B: 0.91083

The novelty gate successfully distinguishes the sensor-remapped B observations from familiar A observations in this particular synthetic setup. This is not a general regime detector; it relies on the sensor mapping shift.

## Interpretation
- **Retention succeeded in this controlled task:** the immutable slow pathway preserves A performance while the fast pathway learns a correction. Dual A MAE stays close to the original model at every checkpoint.
- **Adaptation improved but did not approach refit:** at 400 observations dual B MAE is 0.02995, compared with 0.00525 for checkpoint refit. It is only modestly better than persistent Oja (0.03244), and remains far from the refit baseline.
- This is a useful stability–plasticity improvement: it avoids the large old-regime degradation of both refitting and the earlier persistent Oja learner, but pays for that retention with slower new-regime learning.
- The strong gate separation is specific to simultaneous sensor remapping and dynamics shift. A pure dynamics change with unchanged sensor distribution may not activate the fast pathway. This must be tested separately.
- This is a conventional frozen-backbone + online residual learner + novelty gate, not evidence of AGI or a novel brain mechanism.

## Next
Test a dynamics-only shift with the sensor mapping held fixed. This checks whether the architecture can detect and adapt when the input representation remains familiar but transition rules change. Then investigate faster residual learning while keeping the slow pathway protected. Preserve this result as a baseline.
