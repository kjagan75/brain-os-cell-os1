# E003.4 — Learning from repeated experiments

## Question
Can the learner accumulate evidence over multiple noisy observations, improve its model choice, and revise its preferred explanation after the environment changes?

## Pre-registered task
The known, bounded hypothesis set is y=x, y=-x, y=x² and y=0. Each episode has 200 observations with x cycling through [-2,-1,1,2], with Gaussian observation noise (standard deviation 2.5). For each of 200 deterministic seeds (34001–34200), run:
- **Stationary condition:** one hidden relationship remains active for all 200 observations.
- **Shift condition:** the hidden relationship changes after observation 100 to the next model in a fixed four-model cycle.

The agent maintains an exponentially weighted squared-error score for every hypothesis (decay 0.90), predicts before each observation, and updates all scores after observing the outcome. It is not told whether or when a shift occurs.

## Controls
1. **No-memory baseline:** predicts with the unweighted mean of all four candidate models and does not update.
2. **No-forgetting control:** accumulates squared errors over the full history, so early evidence remains permanently influential.

## Evaluation
Record preferred-model accuracy after observation 1 and 20 in the stationary condition, and after 20 post-shift observations (observation 120) in the shift condition. Evaluate final held-out prediction MSE after 100 stationary observations and after 200 shifted observations using four noiseless evaluator-only probes. Probe outcomes are not fed back to the learner.

## Acceptance criteria
- Stationary model-identification accuracy after 20 observations is at least 80%, and improves on the one-observation result by at least 25 percentage points; paired 95% normal-approximation CI for the per-seed accuracy gain must be above zero.
- Post-shift model-identification accuracy after 20 new observations is at least 80%, and exceeds the no-forgetting control by at least 25 percentage points; paired 95% CI for the per-seed accuracy difference must be above zero.
- Held-out MSE improves by at least 20% over the no-memory baseline in both stationary and shifted conditions.
- All 200 seeds complete in both conditions; tests, reproducibility checks, benchmark and evidence artifact pass.

## Limitations
The hypothesis set is fixed and supplied in advance. This tests accumulation and adaptation within a small known model family, not open-ended discovery, durable memory across process restarts, or general intelligence. The shift is a controlled synthetic change; the learner is not given the hidden model or shift flag. Results do not predict real-world task performance.
