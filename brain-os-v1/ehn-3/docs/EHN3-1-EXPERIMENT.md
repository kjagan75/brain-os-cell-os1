# EHN-3.1 — Homeostatic Adaptive-Threshold Experiment

Status: protocol predeclared; implementation in progress.
Hypothesis: bounded negative feedback from recent firing activity can regulate a neuron's firing rate under changing input intensity while retaining useful signal responsiveness.

## Mechanism

Maintain an exponentially weighted firing-rate estimate:

`r[t] = d * r[t-1] + (1-d) * spike[t]`

Update threshold for the next step:

`theta[t+1] = clamp(theta_base + gain * (r[t] - target_rate), theta_min, theta_max)`

The candidate uses the EHN-1 membrane recurrence, reset and refractory behaviour. Only the threshold is homeostatically adjusted. Rate state and threshold are serialisable. Bounds and all parameters must be finite and validated.

## Matched comparisons

- Frozen EHN-1 default neuron.
- Simple LIF control using the EHN-1 recurrence with adaptation current disabled.
- EHN-3.1 adaptive-threshold candidate.

Use identical input sequences, initial membrane state, leak, reset potential and refractory duration where applicable. Report parameter settings explicitly.

## Scenarios

1. Constant low input.
2. Constant nominal input.
3. Constant high input.
4. Low-to-high intensity shift.
5. High-to-low intensity shift.
6. Signal detection after adaptation: deliver a predeclared signal pulse on a background input and measure response rate and false activations.

Use deterministic independent seeds for generated pulse sequences. Do not tune on evaluation sequences. Include at least 20 seeds for the comparative benchmark.

## Metrics

- Firing rate per window and absolute deviation from target.
- Time to return within a predeclared firing-rate tolerance after intensity shift.
- Signal detection rate and background false-positive rate.
- Mean/minimum/maximum threshold and fraction of time at either threshold bound.
- Mean/maximum absolute membrane potential and adaptation.
- CPU time and approximate heap delta, labelled descriptive only.

## Acceptance gate

Accept EHN-3.1 only if all of the following hold on held-out seeds:
- The candidate reduces firing-rate deviation after input-scale changes versus both fixed-threshold references.
- Signal detection is not materially worse than frozen EHN-1 at the predeclared signal level.
- No unstable threshold oscillation, unbounded state or pathological silence/continuous firing.
- Unit, parameter-boundary and serialization tests pass.
- The result is reproducible and the adaptive mechanism ablation (gain = 0) behaves like the fixed-threshold control.

If the candidate does not beat both references, preserve the negative result and do not add it to the core neuron.

## Limitations

This is a synthetic discrete-time firing-control experiment. It does not establish biological realism, universal homeostasis, better representation learning, generalisation, intelligence or AGI.
