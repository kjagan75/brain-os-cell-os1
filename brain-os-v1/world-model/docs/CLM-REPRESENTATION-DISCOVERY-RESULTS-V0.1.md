# CLM v0.1 Representation Discovery — Initial Results

**Workflow:** [BRAIN-OS CI run 48970616848](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48970616848)  
**Per-seed benchmark artifact:** [Download benchmark JSON](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48970616848/artifacts/16615435228)  
**Commit tested:** `2786fd8c9fa34e0e63c7b44c49e099324c277eeb`  
**Status:** Technical tests passed; scientific result is promising but partial.

## 1. What ran

- 20 independent seeded interaction worlds.
- Eight noisy sensor channels generated from two hidden continuous factors.
- 700 no-op/isolated-action transitions, followed by 40 joint-action discovery transitions.
- 500 held-out transitions per seed with unseen state values and action combinations.
- 64 candidate features; at most 16 selected.
- Separate null worlds with no nonlinear interaction.
- Linear, random-feature, shuffled-outcome and action-blind controls.
- SQLite save/reopen, exact probe-prediction restoration, and one further learning update after restart.

The learner receives only `x`, `action`, and `y`. Hidden factors and the sensor-mixing matrix remain inside the environment. The training and held-out streams use independent random draws but the same hidden sensor mapping.

## 2. Held-out prediction

| Model | Mean held-out MAE | 95% CI |
|---|---:|---:|
| Adaptive feature discovery | **0.14545** | 0.14206–0.14885 |
| Linear baseline | 0.32189 | 0.31393–0.32984 |
| Random-feature control | 0.22960 | 0.21028–0.24892 |
| Shuffled-outcome control | 0.39421 | 0.38341–0.40500 |
| Action-blind control | 0.33714 | 0.32920–0.34508 |

Paired per-seed improvements (positive means adaptive is better):

| Comparison | Relative MAE reduction | Paired 95% CI for absolute reduction |
|---|---:|---:|
| vs linear | 54.8% | 0.16884–0.18403 |
| vs random features | 36.6% | 0.06493–0.10336 |
| vs shuffled outcomes | 63.1% | 0.23809–0.25941 |
| vs action blind | 56.9% | 0.18399–0.19938 |

Mean prequential MAE across the training stream was 0.08039 (95% CI 0.07189–0.08889). Held-out scoring was performed after training and no held-out outcomes were used for updates.

## 3. Representation and null-world findings

- A nonlinear candidate feature was selected in all 20 interaction seeds.
- The selected feature budget saturated at 16 in all 20 seeds (11 base features plus 5 selected nonlinear features). This meets the hard cap but is not evidence of an economical or stable sparse representation.
- The explicit action-product feature (a_0a_1) was selected in 0/20 seeds. The learner selected sensor-pair and sensor-action features instead. It therefore did **not** recover the full interaction equation, particularly the pure joint-action synergy term.
- In the null world, at least one nonlinear candidate was selected in 2/20 seeds (10%). The false-selection tolerance was not numerically pre-registered in protocol v0.1, so this rate must be treated as a measured warning, not a passed false-discovery criterion.
- Null-world held-out MAE was 0.003109 for the adaptive learner versus 0.003106 for the linear baseline. Mean relative degradation was 0.12%; its 95% CI was -0.04% to 0.27%, comfortably inside the 5% performance-degradation limit.
- The active learner stores sufficient statistics, not raw observation rows. Reported retained training rows: zero.

## 4. Persistence and technical validation

- SQLite round-trip restored the selected feature identities, parameters, update count and exact probe prediction.
- A restored model accepted another observation and continued updating without replay.
- The world-model test suite passed 42/42 tests.
- The shared-core regression and remaining BRAIN-OS CI jobs passed in the same workflow run.
- Workflow conclusion: success.

## 5. Conclusion

**Supported:** In this bounded synthetic world, BRAIN-OS can use outcomes to select nonlinear features from raw mixed sensor channels, learn a predictive relationship, retain the resulting model in SQLite, and transfer it to unseen state/action combinations. It substantially outperformed all four controls over 20 seeds.

**Not yet supported:** The learner did not recover the complete planted interaction (the (a_0a_1) feature was never selected); it saturated its 16-feature budget; and the observed 10% null-world nonlinear-feature selection rate needs a predeclared false-discovery tolerance. The candidate grammar itself is designer-supplied. This is not arbitrary representation invention, semantic understanding, open-world causal discovery, or AGI.

## 6. Next validation increment

Do not tune against these held-out results. Freeze a new protocol version before another confirmatory run. It should:
1. pre-register an explicit null-world nonlinear-feature false-selection tolerance;
2. separately score recovery of sensor-pair, sensor-action and action-pair terms;
3. examine why the selector saturates its feature budget and improve complexity control using development/calibration data only;
4. include a distinct calibration stream, resource accounting (CPU, heap and SQLite bytes), and a changed-sensor-map transfer condition;
5. use fresh seeds for the new protocol.

Keep this experiment isolated. Do not integrate it into the V0.3 cognitive engine or E004 memory/retrieval until the next protocol passes and adapter contracts are reviewed.
