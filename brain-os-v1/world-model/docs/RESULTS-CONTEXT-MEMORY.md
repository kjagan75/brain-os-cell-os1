# Context-Indexed Fast Memory — Results

## Validation
- Integrated workflow: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48881867664
- Run 196 completed successfully. All 20 workflow steps passed, including world-model tests and the 20-seed context-memory benchmark.
- 20 independent seeds; 700 A training rows; separate 300-row A calibration stream.
- Online sequence: B 240 → A 240 → B recurrence 240 → C unseen 300.
- 250 held-out transitions per regime.
- Fixed sensor mapping across A, B and C; only transition equations differ.

## Prequential sequence MAE

| Segment | Context bank | Single fast pathway |
|---|---:|---:|
| B first encounter | 0.02035 (95% CI 0.01877–0.02194) | 0.01683 (0.01636–0.01730) |
| A return | 0.00537 (0.00531–0.00543) | 0.00688 (0.00638–0.00739) |
| B recurrence | 0.01498 (0.01357–0.01639) | 0.01616 (0.01574–0.01658) |
| C unseen | 0.02421 (0.02359–0.02484) | 0.02787 (0.02751–0.02822) |

Interpretation:
- First-time B adaptation is worse with the bank: extra context competition and context creation have a cost.
- On A return, the bank returns close to original A performance and outperforms the single-fast-pathway comparator.
- On B recurrence, the bank improves over its own first B encounter and modestly outperforms the single-fast-pathway learner.
- On unseen C, the bank's sequence MAE is lower than the single-pathway comparator.

## Context creation and reuse
- Mean context count: 3 (base A plus two fast slots) in all 20 seeds.
- A B context was created during the first B segment in 16/20 seeds. In 3/20 it was only created on B recurrence; in 1/20 no B-labelled context was created.
- A C-labelled context was created in 19/20 seeds (95%). One seed used both new slots during C; one seed used both during B.
- During B recurrence, the B context was selected for 77.6% of observations on average. This shows reuse, but selection is not yet reliable enough to claim robust context recognition.
- No regime labels are passed to the learner. Labels are used after the run only to classify context-creation events for analysis.

## Held-out evaluation by matched stored context

| Regime/context | Held-out MAE | 95% CI | Seeds |
|---|---:|---:|---:|
| A/base | 0.00518 | 0.005166–0.005201 | 20 |
| B/fast context | 0.02216 | 0.01361–0.03071 | 16 |
| C/fast context | 0.01469 | 0.00867–0.02070 | 19 |

Held-out rows are evaluation-only. They do not update context scores, selection or weights. B and C statistics include only seeds where the corresponding labelled context was created.

## Resource use and limits
- 3 contexts maximum.
- 528 scalar model parameters in total across the three contexts (176 per context in this setup).
- 0 retained observation rows; no replay.
- Slow A representation and readout remain immutable.
- Context selection compares each stored predictor's smoothed error on the current observed transition, then selects for the next prediction. This is a finite-regime prediction-competition mechanism, not semantic concept recognition.
- Duplicate context creation still occurred in 2/20 seeds, and the B context was not always created on first encounter. Context selection during B recurrence averaged 77.6%, so context recognition is partial.
- Independent deterministic streams are used for each segment; state continuity across regime boundaries is not modelled.

## Conclusion
The bounded context bank provides early evidence for retaining and reusing compact predictors without storing or replaying the observation history. It can return to A, often create a C context, and reduce error on B recurrence and C relative to a single fast pathway. However, it pays a first-encounter cost, does not reliably create B at first exposure, and selects the B context for only 77.6% of B recurrence observations. It is not yet a robust continual-learning solution.

Next experiment should focus on reducing duplicate contexts and improving context selection using a calibrated, context-specific predictive likelihood or residual signature, while preserving the strict prequential protocol and fixed memory bound.
