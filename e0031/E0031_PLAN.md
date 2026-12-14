# E003.1 — Independent Knowledge Discovery

## Hypothesis
A learner that autonomously forms action hypotheses, identifies uncertainty, selects experiments and updates beliefs can predict an independently hidden reward mapping more accurately than a non-learning constant-prior predictor on held-out observations.

## Task
- Five actions with independently generated and shuffled hidden reward means per seed.
- Reward noise standard deviation: 0.08.
- 120 training observations per episode.
- 20 held-out observations per action, generated only after training.
- 50 paired seeds: 18029–18078.
- The agent receives only an observation function; hidden reward means remain inside the evaluator closure.

## Controls
1. Non-learning prior predictor: constant mean 0.5.
2. Random-choice control: uniformly selected action.
3. Scripted lookup control: always select action 0 despite the hidden mapping being independently shuffled.

## Primary metric
Held-out prediction mean squared error (MSE), computed against the same held-out observations for the learner and prior baseline.

## Pre-registered acceptance
- At least 10% lower mean held-out MSE than the prior baseline.
- Paired 95% normal-approximation confidence interval for (learner MSE − prior MSE) has upper bound below zero.
- All 50 seeds complete reproducibly; all five actions receive training observations.
- Every learning step records knowledge gap, hypotheses, selected experiment, prediction, observation and updated belief.
- Unit tests pass and raw per-seed results plus configuration are uploaded.

Decision accuracy for the learned best action, random-choice control and scripted lookup control is reported as a secondary diagnostic, not used to replace the primary metric.

## Limitations
- Synthetic stationary task with five actions and bounded rewards.
- The agent's confidence score is an exploration heuristic, not a calibrated Bayesian posterior.
- The 95% interval uses a normal approximation over 50 paired seed-level differences.
- This experiment tests a small independent discovery loop only; it does not demonstrate autonomous scientific reasoning, general intelligence, persistence across restarts or collective intelligence.
