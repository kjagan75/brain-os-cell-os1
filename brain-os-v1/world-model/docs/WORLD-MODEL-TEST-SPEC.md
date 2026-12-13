# BRAIN-OS World-Model Generalisation Test

Status: specification and deterministic environment scaffold; learner comparison pending.

## Objective

Test whether the BRAIN-OS mathematical core can learn a compact internal model of an unfamiliar system from observations and interventions, then predict outcomes in unseen conditions. This is a more demanding and more relevant test than the chess feature-association experiment.

This is not an AGI test. It is a falsifiable test of system identification, temporal prediction, transfer, and adaptation on a small CPU.

## Environment: hidden nonlinear dynamical world

The learner receives only:
- current observed scalar state x(t)
- chosen intervention/action u(t)
- next observed scalar state x(t+1)

It is not given the hidden coefficients or the governing equation.

The world has two hidden regimes:

Regime 1:
  x(t+1) = clip(0.62*x(t) + 0.24*u(t) + 0.18*x(t)^3 + noise)

Regime 2:
  x(t+1) = clip(0.38*x(t) + 0.34*u(t) - 0.22*x(t)^3 + noise)

State is clipped to [-1, 1]. Actions are bounded to [-1, 1]. Training noise is small and seeded. Evaluation includes clean and noisy trials.

The regime identity and coefficients are hidden from the learner. Training and held-out initial states, action sequences, and transition regimes are disjoint by seed. The test must also include an intervention split: action combinations not present in training.

## Required model comparisons

All models receive identical observations, actions, training transitions, and compute budgets.

A. Persistence baseline: predict x(t+1)=x(t).

B. Linear online learner: learn x(t+1) from x(t) and u(t), with no nonlinear state.

C. Nonlinear feature baseline: fixed polynomial features [x, u, x², xu, u², x³], online-fitted readout. This is a strong, transparent baseline and reveals whether the task can be solved by supplied features.

D. BRAIN-OS hybrid model: EHN-1 temporal neuron dynamics and local synaptic plasticity must be part of the prediction path. A separate global regression learner must not be allowed to do all the learning while the neuron is decorative.

E. Ablation control: the same BRAIN-OS architecture with leak/adaptation/refractory/STDP disabled or replaced by a stateless control, while keeping parameter count and input access as comparable as possible.

The implementation must document exactly which parameters are learned, which are fixed, and whether any target teaching signal is supplied.

## Evaluation phases

1. **Learning curve:** prediction error after 10, 25, 50, 100, and 250 observed transitions.
2. **Held-out initial conditions:** unseen starting states and action sequences.
3. **Intervention generalisation:** unseen action combinations, not just shuffled samples.
4. **Regime switch:** after learning regime 1, world switches to regime 2. Measure adaptation speed and old-regime retention.
5. **Delayed retention:** evaluate again after an idle interval and after unrelated transitions.
6. **Noise robustness:** repeat with observation/process noise.
7. **Resource budget:** wall-clock, peak heap, model size and number of learned parameters on a normal CPU.

## Metrics

- Mean absolute prediction error (MAE) and root mean squared error (RMSE).
- Error by phase and by random seed.
- Samples required to reach a predeclared error threshold.
- Adaptation steps after regime switch.
- Retention loss after interference.
- CPU time, peak heap, and parameter count.

Use at least 20 independent seeds for the final benchmark. Publish per-seed results, mean, standard deviation, and confidence intervals. No aggregate-only report.

## Pass criteria

The hybrid model is considered promising only if:
- it beats persistence and the linear baseline on held-out nonlinear prediction;
- it is competitive with the nonlinear feature baseline, or explains a clear resource/online-adaptation advantage;
- it beats the stateless ablation on at least one predeclared temporal/generalisation/adaptation metric;
- the result repeats across seeds with uncertainty reported;
- it uses no hidden regime labels, future observations, test leakage, external engine, or LLM.

A result where the nonlinear feature baseline wins is still useful: it tells us the current neuron model has not yet earned its complexity.

## Scientific boundaries

This environment has a known mathematical generator. We hide its rule from the learner, not from the experiment evaluator. Passing establishes a narrow system-identification capability, not autonomous representation discovery or AGI. Because the state/action interface is supplied, this test does not yet test raw sensory perception or self-invented concepts.

## Implementation order

1. Freeze this environment and seeded data splits.
2. Implement and test A/B/C baselines.
3. Implement a genuine EHN-1 prediction path and stateless ablation.
4. Run smoke tests, then 20-seed benchmark.
5. Record all results and interpretation in Markdown.
6. Do not merge this branch or alter main without explicit approval.
