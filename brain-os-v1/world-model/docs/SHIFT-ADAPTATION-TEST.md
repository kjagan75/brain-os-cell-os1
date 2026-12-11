# Representation Adaptation — Shift Test Protocol

## Question
Can the learned sensory representation and predictor recover after both the sensor mapping and the world dynamics change, and what happens to previously learned performance?

## Environment
Regime A and regime B use different seeded 16×3 sensor mixing matrices and different latent transition equations. Each learner sees only sensor observations, action vectors and next sensor observations. No latent state or mixing matrix is passed to a learner.

## Procedure
1. Train a representation and linear readout on 700 regime-A transitions.
2. Evaluate the original model on held-out A and B data.
3. Expose a sequential regime-B adaptation stream.
4. At 50, 100, 200 and 400 observations, fit a fresh streaming covariance representation and readout using only the prefix observed so far.
5. Evaluate each adapted model on held-out B and held-out A.

## Interpretation boundary
This is a controlled re-fit baseline, not yet continual online adaptation: at each checkpoint it recomputes a representation from the available B prefix and trains a new readout. It does not preserve old representation parameters while adapting. Retention is measured by testing the new model on old-regime held-out data; catastrophic forgetting is therefore directly observable. Future work should test a single persistent learner that updates without resetting.

No LLM, hidden labels or oracle mapping enter learning. The method is conventional streaming covariance PCA plus a linear predictor, not AGI or autonomous concept formation.
