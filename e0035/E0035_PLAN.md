# E003.5 — Independent Learning Validation

## Objective
Validate the integrated E003 learning cycle on held-out hidden configurations: select informative experiments, identify a relationship from noisy evidence, expand beyond an initial hypothesis set when it fails, retain evidence, and adapt after an unannounced environment shift.

## Held-out environment family
Eight deterministic candidate relationships are supplied as a bounded hypothesis grammar:
1. y=x
2. y=-x
3. y=x²
4. y=0
5. y=0.5x+1
6. y=-0.5x-1
7. y=0.5x³
8. y=|x|-0.5

The agent initially activates only y=x and y=-x. The other six candidates are inactive until persistent prediction error triggers expansion. Hidden relationships and shift timing remain evaluator-side. Candidate inputs are {-2,-1,1,2}; outcomes include Gaussian noise with standard deviation 0.8.

## Conditions
- **Stationary:** one hidden relationship for 100 observations.
- **Shifted:** one hidden relationship for observations 1–60, then a different relationship for observations 61–100. The agent receives no shift notification.
- 400 deterministic seeds (35001–35400) per condition. The hidden starting relationship is balanced across the eight candidates.

## Agent
- Select the next input by maximizing disagreement among currently active hypotheses, adjusted for how often that input has already been tested.
- Predict using the currently preferred active hypothesis.
- Update exponentially weighted squared-error scores for all candidates (decay 0.85).
- Expand the active set to all eight candidates after two consecutive prediction errors above 1.5.
- Continue updating scores after expansion so the preferred explanation can change.

## Controls
- **Closed-set control:** cumulative squared-error selection restricted to the initial two hypotheses.
- **No-forgetting control:** cumulative squared-error selection across all eight hypotheses, retaining early evidence after the shift.

## Pre-registered acceptance
- Stationary correct-model identification after 20 observations >=90%; paired 95% normal-approximation CI for accuracy gain over the one-observation checkpoint has lower bound >0.
- After the hidden shift, correct-model identification after 20 new observations >=90%; paired 95% CI for accuracy gain over the no-forgetting control has lower bound >0.
- At least 70% of stationary episodes trigger hypothesis expansion.
- Mean held-out prediction MSE after training <0.10 in both conditions.
- All 400 seeds complete in both conditions; tests, reproducibility checks, benchmark and evidence artifact pass.

## Held-out evaluation
After the final observation, evaluate predictions on all four candidate inputs against the evaluator's hidden relationship without feeding those probe outcomes back to any learner. The primary identification checkpoints are at observation 20 (stationary) and observation 80 (20 observations after the shift).

## Limitations
This validates an integrated learning loop over a bounded, supplied function grammar and held-out hidden configurations. It does not demonstrate open-ended mathematical theory invention, learning an entirely unknown model family, durable memory across process restarts, general intelligence, or real-world migration capability. The synthetic benchmark does not predict real-world task performance.
