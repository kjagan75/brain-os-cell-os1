# E003.3 — Hypothesis revision under model misspecification

## Question
Can the learner recognise when none of its current explanations adequately accounts for an observation, expand its hypothesis set using a bounded model grammar, and revise its preferred explanation?

## Pre-registered environment
Four hidden deterministic relationships with Gaussian observation noise (standard deviation 0.15): y=x, y=-x, y=x², and y=0. The learner initially knows only the first two. Candidate discovery grammar contains y=x² and y=0. Hidden models are balanced across 200 seeds (50 each).

## Procedure
1. Predict both initial models at x=2 before observing.
2. Observe one noisy outcome.
3. If the best initial model's absolute error exceeds 0.6, flag model misspecification and expand the hypothesis set with the two bounded candidate models.
4. Score the active hypotheses by squared prediction error and record the revised preference.
5. Compare against a closed-set control restricted to the initial two hypotheses.

## Acceptance
At least 10 percentage-point improvement in correct hidden-model identification over the closed-set control; paired 95% normal-approximation confidence interval for the accuracy difference entirely above zero; exactly 50 episodes per hidden model; tests and evidence artifact pass.

## Measurements
Per-seed hidden model, prediction-first trace, selected experiment, observed outcome, revision trigger, expanded model set, hypothesis scores, accuracy, elapsed time, Node RSS and heap.

## Limitations
The agent does not invent arbitrary mathematical theories. Its discovery space is a predeclared, bounded model grammar. A single diagnostic observation at x=2 is sufficient to distinguish these four deliberately separated functions. This is a controlled test of model-misspecification detection and bounded hypothesis revision, not general scientific reasoning.
