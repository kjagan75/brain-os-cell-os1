# E0 research basis and design decisions

This note records research foundations used to select E0 mechanisms. It is not a claim that the prototype implements the full theories.

## 1. Homeostasis as a computational control problem

Hulme, Morville and Gutkin, "Neurocomputational theories of homeostatic control", Physics of Life Reviews (2019), DOI: https://doi.org/10.1016/j.plrev.2019.07.005

Design implication:
- Represent internal variables explicitly.
- Define acceptable operating bounds.
- Derive needs from deviations rather than inventing arbitrary task rewards.
- Treat homeostatic control as predictive regulation, not simply a fixed scalar reward.

E0 status: internal state variables and a basic integrity/resource guard exist. Predictive homeostatic control is not implemented.

## 2. Intrinsic motivation and learning progress

Aubret, Matignon and Hassas, "An Information-Theoretic Perspective on Intrinsic Motivation in Reinforcement Learning: A Survey", Entropy 25(2), 327 (2023), DOI: https://doi.org/10.3390/e25020327

Design implication:
- Distinguish novelty, surprise/prediction error, information gain and skill learning.
- Do not equate raw novelty with useful learning.
- Track learning progress and transfer, not only accumulated observations.
- Evaluate exploration under sparse feedback.

E0 status: a transparent uncertainty/knowledge-gap drive exists. Information gain, prediction-error learning progress and skill transfer are future work.

## 3. Intrinsic metacognitive learning

Liu and Van Der Schaar, "Position: Truly Self-Improving Agents Require Intrinsic Metacognitive Learning", ICML 2025, PMLR 267, pp. 81714–81727:
https://proceedings.mlr.press/v267/liu25cw.html

The paper separates metacognition into:
- Metacognitive knowledge: assess capabilities, tasks and learning strategies.
- Metacognitive planning: decide what and how to learn.
- Metacognitive evaluation: assess learning outcomes and improve future learning.

Design implication:
- E0 should progress from caller-supplied gaps to self-assessed capability gaps.
- Strategy selection should use evidence about prior outcomes.
- The system should measure whether its learning method improved, not merely whether it completed a toy task.

E0 status: autonomous selection from a finite synthetic concept inventory is implemented. A first task-conditioned forecast now uses prior outcomes, but intrinsic capability discovery and adaptive strategy selection are not yet implemented.

## 4. Predicting learning progress and competence

Gaven et al., "MAGELLAN: Metacognitive predictions of learning progress guide autotelic LLM agents in large goal spaces", ICML 2025, PMLR 267, pp. 18920–18953:
https://proceedings.mlr.press/v267/gaven25a.html

Design implication:
- A learner needs estimates of its own competence and expected learning progress to prioritize goals.
- Those estimates should be evaluated against observed outcomes rather than treated as ground truth.
- Goal selection should eventually consider expected learning progress, task difficulty and uncertainty.

E0 status: before each synthetic fact lookup, the agent forecasts success from previous outcomes in that task family. The outcome is persisted and used for the next forecast. This is a simple Beta-Bernoulli baseline, not a learned semantic competence model and not a learning-progress predictor.

## 5. Competence awareness in unfamiliar environments

Valiente and Pilly, "Metacognition for Unknown Situations and Environments (MUSE)", Neural Networks 194 (2026), article 108131, DOI: https://doi.org/10.1016/j.neunet.2025.108131

Design implication:
- Estimate competence on a task rather than assume competence.
- Use self-assessment to guide strategy selection.
- Evaluate performance on unfamiliar or out-of-distribution tasks.

E0 status: reserved as a design direction; no MUSE implementation is copied.

## Engineering decision: first calibration monitor

The monitor stores each predicted probability of success alongside the eventual binary outcome. It reports:
- Brier score: mean squared probability error, a proper scoring rule for binary outcomes.
- Absolute calibration gap: difference between mean predicted probability and observed success rate.
- Beta(1,1) posterior mean: a smoothed descriptive estimate of the overall success rate.
- 95% Wilson score interval: uncertainty around the observed binary success rate.

These metrics answer different questions. Brier score combines calibration and resolution; the aggregate calibration gap alone can hide overconfidence in some task groups and underconfidence in others. The Wilson interval is a frequentist interval, not a Bayesian credible interval. The Beta posterior mean is not a substitute for task-conditioned calibration.

The agent now uses the posterior mean from prior outcomes in the same task context as its pre-action success forecast. This removes the previous arbitrary fixed competence increment. The task-conditioned estimate is reported separately from the generic internal-state competence field. With only a few synthetic trials, the estimate is highly uncertain and must not drive broad claims.

Engineering guardrails:
- Forecasts are computed before the environment is queried.
- Outcomes are appended to SQLite and survive process restarts.
- Empty evidence uses the Beta prior for a forecast but reports evaluation metrics as undefined until an outcome exists.
- Do not promote strategies from a small aggregate score; later work must use task/regime partitions, repeated trials and held-out evaluation.

## Engineering sequence

1. Persistent experience and knowledge records with provenance.
2. Measurable prediction and outcome evaluation.
3. Task-conditioned capability estimates with uncertainty.
4. Metacognitive planning and strategy selection.
5. Controlled candidate strategy evolution with held-out evaluation.

The first synthetic environment is deliberately finite and deterministic. It proves only that the code can discover a missing concept from an exposed inventory, query a bounded environment, store evidence, and resume after restart. The forecast mechanism is only a single task-family baseline. It does not prove open-ended curiosity, broad knowledge acquisition, general reasoning, or AGI.


## 6. Controlled task selection and learning progress

The next implementation step is a deliberately bounded experiment inspired by the distinction between competence estimates and learning-progress-based goal selection in MAGELLAN (Gaven et al., ICML 2025, https://proceedings.mlr.press/v267/gaven25a.html) and the broader intrinsic-motivation survey (Aubret et al., Entropy 2023, https://doi.org/10.3390/e25020327).

E0 now contains an offline synthetic curriculum simulator with three stipulated learning curves. It compares uniform random selection, round-robin selection, and a short-window empirical learning-progress heuristic with an exploration bonus. Each policy gets an equal training budget; then the policy is frozen and evaluated on held-out outcomes for each family. Paired-seed bootstrap intervals compare adaptive selection with both controls.

This experiment is intentionally not wired into the live autonomous agent. The simulator has a hand-specified practice-dependent success probability, no real representation learning, no causal model, and no transfer to unseen tasks. A positive result would only justify a more realistic experiment; it would not validate a general learning policy. No promotion is permitted.