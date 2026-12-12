# Prediction-Error-Driven Dual-Timescale — Protocol

## Question
Can the learner detect a change in action-to-outcome dynamics when the sensor mapping and marginal sensor distribution remain familiar, then adapt a fast pathway without changing its slow learned model?

## Protocol
- Train the slow representation/readout on 700 regime-A transitions.
- Calibrate the prediction-error detector on a separate 300-transition A stream. Calibration is used only for the threshold; it does not update model weights.
- Detector score is normalized one-step prediction RMSE. An exponential moving average (EMA, rate 0.12) is compared with 1.15 times the 99.5th-percentile A-calibration EMA.
- For each incoming B transition, predict before reading its target. After the target arrives, update the EMA and gate. Only if the gate is open, update the fast Oja subspace and residual normalized-LMS head.
- Checkpoints at 50, 100, 200 and 400 B observations.
- Then stream 400 A observations to test switch-back and whether the gate closes again.
- Compare frozen A, checkpoint refit, persistent Oja, sensor-novelty dual-timescale, and prediction-error dual-timescale.
- 20 independent seeds; 250 held-out transitions per regime.

## Leakage and retention controls
- No hidden state, regime label, transition equation or sensor-mixing matrix is supplied to the learner.
- The slow A mean, components and readout are immutable.
- Calibration stream is separate from model fitting and used only to set the threshold.
- Held-out A/B rows are evaluation-only: no threshold, gate, representation or weight updates use them.
- Online streams are prequential: each prediction precedes observation of its target; the target may then update the detector and fast learner.
- No replay and no observation rows retained by the learner. Reported checkpoint refit is an explicitly separate batch baseline.

## Metrics
- Held-out B MAE at each adaptation checkpoint.
- Held-out A MAE at each checkpoint (old knowledge retention).
- Error-gate state, threshold and number of gated updates.
- Held-out A and B performance after B→A switch-back.
- Frozen, refit, persistent and sensor-novelty baselines.

## Limits
This is a controlled synthetic dynamics-shift experiment. A positive result would establish only that this detector/learner combination handles this shift family. It would not establish general causal learning, autonomous concept formation or AGI.
