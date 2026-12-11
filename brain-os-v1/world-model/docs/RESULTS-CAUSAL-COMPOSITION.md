# Causal Composition Learning — Results

## Status
Implementation added; integrated CI validation pending.

## Intended evidence
The experiment tests whether an online learner can infer action effects from randomized isolated interventions and compose those effects to predict previously unseen simultaneous action combinations.

The benchmark compares an additive state/action predictor with action-blind and action-channel-shuffled controls over 20 seeds. It reports pair/triple combination MAE, action-effect coefficient error, parameter count and retained observation rows.

## Interpretation boundary
A positive result would show compositional prediction in a small, known additive model family. It would not show that the system independently invented causal concepts or discovered a general causal graph. The model class supplies a linear state/action factorization, and the world is fully observed and synthetic.

Replace this status with exact workflow evidence and measured results after the full integrated CI run completes.
