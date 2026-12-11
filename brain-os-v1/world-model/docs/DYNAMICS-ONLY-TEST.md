# Dynamics-Only Adaptation — Protocol

## Question
Can the dual-timescale learner detect and adapt when the latent transition rules change but the sensor mapping remains fixed?

## Controlled change
- Regime A and B use the same fixed 16×3 sensor mixing matrix (mapping seed 101).
- Regime A and B use different latent transition equations.
- The learner receives only 16 current sensor values, 3 action values and 16 next sensor values.
- No hidden latent state, equation, regime label or mixing matrix is provided.

## Comparison
For each of 20 seeds:
1. Fit original A model on 700 A transitions.
2. Initialize independent frozen, dual-timescale and persistent learners from equivalent A training data.
3. Stream 400 B transitions once, updating the dual and persistent learners sequentially.
4. Evaluate at 50/100/200/400 observations on 250 held-out B and 250 held-out A transitions.
5. Fit the checkpoint-refit baseline only on the available B prefix.
6. Report MAE, novelty-gate activation on A/B, 95% confidence intervals and retained observation rows.

Held-out data is evaluation-only. No replay or retained observation rows are used by online learners.

## Hypothesis and falsification
The previous dual-timescale result relied on sensor reconstruction novelty. If the sensor mapping and distribution remain familiar, the gate may stay closed even though dynamics changed. If B gate activation remains near A activation and dual B accuracy remains near frozen performance, the current novelty gate is falsified as a general change detector.

## Scope
This isolates dynamics changes in one synthetic world. It does not establish general change detection, causal understanding or AGI.
