# Dual-Timescale Adaptation — Protocol

## Hypothesis
A stable regime-A pathway plus a fast residual learner can approach checkpoint-refit adaptation while retaining more old-regime behaviour.

## Architecture
- **Slow pathway:** regime-A PCA mean/components and linear predictor are immutable after initialization.
- **Fast pathway:** a separate fixed-rank Oja subspace adapts its mean and components online; a normalized-LMS head learns the residual between observed next sensors and the frozen slow prediction.
- **Novelty gate:** reconstruction residual under the frozen slow representation is calibrated from regime-A training inputs only. The fast correction is gated by this score, aiming to suppress it on familiar A inputs while enabling it on remapped B inputs.
- **Memory:** fixed-size model state only. No observation replay, retained rows, checkpoint refit, or held-out updates.

## Comparison
Use the same 20 seeds, 700 A training transitions, 400 sequential B adaptation transitions, 250 held-out transitions per regime, and checkpoints 50/100/200/400 as the previous experiments:
1. Frozen A model.
2. Checkpoint-refit baseline.
3. Persistent Oja + normalized-LMS baseline.
4. Dual-timescale slow/frozen + fast/residual learner.

Report B MAE, A MAE, gate activation on A and B, and 95% confidence intervals. Held-out data is evaluation-only.

## Caveats
This is a conventional online residual-learning design with a novelty gate, not a novel brain mechanism or AGI. The gate relies on sensor reconstruction novelty and may fail for pure dynamics shifts that do not alter the sensor distribution. A positive result is limited to this controlled synthetic task.
