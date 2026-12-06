# E003.4 — Learning from repeated experiments

## Question
Can the learner retain evidence across repeated experiments, improve held-out predictions, and revise its preferred explanation after the environment changes?

## Pre-registered task
The known, bounded hypothesis set is: y=x, y=-x, y=x² and y=0. Each episode has 200 observations with x cycling through [-2,-1,1,2], plus Gaussian noise (standard deviation 0.2). For each of 200 deterministic seeds (34001–34200), run:
- **Stationary condition:** one hidden relationship remains active for all 200 observations.
- **Shift condition:** the hidden relationship changes after observation 100 to the next model in a fixed four-model cycle.

The agent maintains an exponentially weighted squared-error score for every hypothesis (decay 0.90), predicts before each observation using its currently preferred hypothesis, and updates all scores after observing the outcome. It is not told whether or when a shift occurs.

## Controls
1. **No-memory baseline:** predicts with the unweighted mean of all four candidate models and does not update.
2. **No-forgetting control:** accumulates squared errors over the full history, so early evidence remains permanently influential.

## Evaluation
At observations 81–100, score the stationary condition on all four x values as held-out probes. At observations 181–200, score the shifted condition on the same probes. Also measure the no-forgetting control on the shifted condition. The probe outcomes are computed from the evaluator's hidden model and are not fed back to the learner.

## Acceptance criteria
- At least 20% lower mean held-out MSE than the no-memory baseline in the stationary evaluation window.
- At least 20% lower mean held-out MSE than the no-memory baseline in the post-shift evaluation window.
- At least 10% lower post-shift held-out MSE than the no-forgetting control.
- All 200 seeds complete in both conditions; tests, reproducibility checks, benchmark and evidence artifact pass.
- Report paired 95% normal-approximation confidence intervals for the per-seed MSE differences against each control.

## Limitations
The hypothesis set is fixed and supplied in advance. This experiment tests evidence accumulation and adaptation within a small known model family, not open-ended discovery, durable memory across process restarts, or general intelligence. The shift time and model transition are evaluator-side only, but the experiment schedule is known. Results are synthetic and do not predict real-world task performance.
