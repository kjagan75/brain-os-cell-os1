# Prediction-Error-Driven Dual-Timescale — Results

## Validation
- Initial integrated 20-seed CI run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48879473892
- Run 157 completed successfully; all workflow steps, including world-model tests and the new 20-seed benchmark, passed.
- A follow-up integrated run validates a small instrumentation correction that makes evaluation predictions side-effect-free: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48879551692 (in progress at time of this results update).
- 20 seeds; 700 A training transitions; separate 300-row A error-calibration stream; 400 B adaptation transitions; 400 A switch-back transitions; 250 held-out transitions per regime.
- Same sensor mapping in A and B; only transition dynamics change.

## Held-out B prediction (MAE; lower is better)

| B observations | Frozen A | Prediction-error dual | Persistent Oja | Sensor-novelty dual | Checkpoint refit |
|---:|---:|---:|---:|---:|---:|
| 50 | 0.02436 | 0.01821 | 0.02290 | 0.02435 | 0.01542 |
| 100 | 0.02436 | 0.01875 | 0.01970 | 0.02435 | 0.00798 |
| 200 | 0.02436 | 0.01725 | 0.01662 | 0.02435 | 0.00552 |
| 400 | 0.02436 | 0.01706 | 0.01361 | 0.02435 | 0.00525 |

Prediction-error dual at 400: 0.01706 (95% CI 0.01409–0.02003). Frozen A: 0.02436 (95% CI 0.02411–0.02460). The new detector enables adaptation where sensor novelty was effectively blind, but persistent Oja and checkpoint refit remain more accurate on B.

## Held-out A retention during B adaptation

| B observations | Original A | Prediction-error dual |
|---:|---:|---:|
| Before shift | 0.00516 | 0.00516 |
| 50 | — | 0.01132 |
| 100 | — | 0.01187 |
| 200 | — | 0.01440 |
| 400 | — | 0.01458 |

At 400, A MAE is 0.01458 (95% CI 0.01074–0.01842). The fast residual pathway helps B but interferes with A while the detector remains open. This is a real stability–plasticity cost, not preserved old knowledge.

## B→A switch-back

After 400 sequential A observations following the B adaptation stream:
- Gate closed in all 20 seeds.
- Held-out A MAE recovered to 0.005157 (95% CI 0.005138–0.005177), essentially the original A score.
- Held-out B MAE returned to 0.024357 (95% CI 0.024112–0.024601), the frozen-model score.

This shows the detector can close the fast pathway again when consequences return to the original regime. It does not show simultaneous retention of both regimes: with one fast pathway and no context-indexed memory, closing the gate also removes the B correction.

## Interpretation
1. **The prediction-error detector succeeds where sensor novelty failed.** Same sensors, changed transition outcomes: the error-driven fast pathway improves held-out B MAE from 0.02436 to 0.01706.
2. **It is not the best adapter.** Persistent Oja reaches 0.01361 and checkpoint refit 0.00525 at 400 observations.
3. **Old-regime performance is temporarily harmed.** A MAE rises to 0.01458 while the B correction is active.
4. **Switch-back recovers A.** After 400 A observations the gate closes in every seed and A MAE returns to 0.00516; B correction is no longer applied.
5. The next meaningful question is whether a small context/regime memory can preserve separate fast corrections and select them from prediction consequences, without replaying the full history or leaking held-out data.

This is a controlled synthetic result using conventional online error monitoring, Oja updates and normalized-LMS residual learning. It is not evidence of AGI, general causal understanding or autonomous concept formation.

## Reproducibility
- Protocol: PREDICTION-ERROR-DUAL-TEST.md
- Implementation: src/prediction-error-dual-predictor.mjs and src/prediction-error-dual-benchmark.mjs
- Test: test/prediction-error-dual.test.mjs
