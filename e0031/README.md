# E003.1 — Independent Knowledge Discovery

A cell starts with an uninformative prior over five actions and no access to the environment's hidden reward mapping. It forms reward hypotheses, identifies the largest knowledge gap, selects an experiment, observes the outcome and updates its own belief.

## Learning loop
1. Form a prediction and uncertainty estimate for each action.
2. Identify an unobserved or uncertain action as a knowledge gap.
3. Select an experiment using an upper-confidence hypothesis score.
4. Observe the environment's outcome.
5. Update the action belief using an online mean update.
6. Record the hypothesis, experiment, observation and belief update.

## Controls and evaluation
- Prior-only predictor: always predict reward 0.5.
- Random-choice control: select an action uniformly.
- Scripted lookup control: always select action 0, while the hidden reward mapping is shuffled independently for every seed.
- Held-out evaluation: independent observations from every action after training.

The evaluator owns the hidden mapping; the learner receives only an observation function. This is a bounded synthetic discovery task, not evidence of general intelligence or consciousness.

## Run
```bash
npm --prefix e0031 test
npm --prefix e0031 run benchmark
```
