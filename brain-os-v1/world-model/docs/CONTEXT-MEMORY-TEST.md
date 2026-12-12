# Context-Indexed Fast Memory — Protocol

## Question
Can a small learner recognise a previously encountered dynamics regime from prediction consequences and reuse its compact correction, while creating a new correction for an unseen third regime without replaying prior observations?

## World and sequence
- Fixed 16-sensor/3-latent mapping in every regime.
- A, B and C have different latent transition equations; only the observable x, action u and next observation y are supplied.
- Train the immutable slow representation/readout on 700 A transitions.
- Calibrate the prediction-error threshold on a separate 300-transition A stream.
- Online sequence: B (240) → A (240) → B recurrence (240) → unseen C (300).
- 20 seeds; 250 held-out transitions per regime.
- Maximum 3 contexts: base A plus at most two fast contexts for B and C.
- Candidate context created after 12 consecutive high-error observations if capacity remains.

## Learner protocol
1. Predict with the currently selected context before observing y.
2. After y arrives, score all stored contexts on that same transition.
3. Update each context's smoothed prediction-error score; do not update its weights unless selected.
4. Select the context with the lowest smoothed error for the next prediction.
5. If the active context has exceeded the A-calibrated prediction-error threshold for 12 consecutive observations, create a new context if the fixed capacity allows.
6. Only the selected non-base context updates its own fast Oja representation and residual normalized-LMS head.
7. The slow A pathway never changes.

Regime labels are used only by the benchmark to interpret when contexts were created; they are not passed into the learner. Held-out data are evaluation-only: they do not update error scores, context selection or weights. No observation replay or retained observation rows.

## Comparisons and measurements
- Single fast pathway from prediction-error dual-timescale learner.
- Context-bank learner.
- Per-segment prequential MAE, selected-context counts, context creation events, B-context reuse during recurrence, held-out A/B/C MAE, context count and parameter count.
- Check whether C creates a third context and whether A/B contexts are reused.

## Limits
This is a synthetic finite-regime benchmark. Context selection uses prediction-error competition among stored predictors. It is not unrestricted concept formation, causal inference or AGI. Independent stream segments use distinct deterministic seeds; boundary-state continuity is not modelled in this first test.
