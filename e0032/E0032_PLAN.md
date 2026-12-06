# E003.2 — Hypothesis-driven experimentation

## Question
Can an agent compare competing explanations, predict outcomes before observing, and choose an experiment that maximally distinguishes the explanations?

## Task and hypothesis
Two competing models explain a hidden relationship: H+ predicts y=x and H- predicts y=-x. Candidate interventions are x in {-1,0,1}. The agent receives model predictions, selects the candidate with maximum disagreement, records predictions before observation, observes one noisy outcome, then scores both hypotheses by squared prediction error.

## Controls
- Random experiment: choose one of the three candidate x values uniformly.
- Fixed uninformative experiment: x=0.
- 200 paired deterministic seeds, 24001–24200, with a balanced hidden-model assignment (100 H+ and 100 H-); Gaussian noise standard deviation 0.35.

## Primary metric and acceptance
Correct identification of the hidden hypothesis after one observation. Pass only if the discriminating strategy exceeds random experiment selection by at least 10 percentage points and the paired 95% normal-approximation confidence interval for the accuracy difference has lower bound above zero.

## Evidence and resource measurement
Capture all per-seed outcomes, pre-observation predictions, chosen experiment, observed result, updated hypothesis scores, elapsed benchmark time, Node RSS and heap usage. These are measurements of the small E003.2 benchmark only, not the later software migration workload.

## Limitations
Only two known candidate explanations and three interventions in a synthetic linear task. This tests experiment discrimination, not generation of arbitrary scientific theories, causal inference in real systems, or general intelligence.
