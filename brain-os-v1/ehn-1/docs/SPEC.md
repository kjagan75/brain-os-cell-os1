# EHN-1 Mathematical Specification

Status: prototype specification, 2026-12-11

## 1. Goal and boundary

Implement the smallest reproducible hybrid neuron network that learns a temporal association from experience on a normal CPU. The model combines continuous membrane state, discrete spikes, adaptation, refractory behaviour, and local spike-timing-dependent synaptic plasticity (STDP).

This is a deliberately bounded research prototype. It does not claim that this model is a complete biological neuron, that STDP alone explains learning, or that a successful association experiment demonstrates AGI.

## 2. Neuron state

For neuron i at discrete time t:

- v_i(t): membrane potential
- a_i(t): adaptation current
- q_i(t): remaining refractory steps
- s_i(t) ∈ {0,1}: spike event

Parameters:

- λ ∈ (0,1): membrane leak
- ρ ∈ (0,1): adaptation decay
- β ≥ 0: adaptation increment after a spike
- θ > 0: firing threshold
- R: reset potential
- r ≥ 0: refractory duration

For an input current I_i(t), if q_i(t)>0 the neuron does not fire, q_i is decremented, and adaptation decays. Otherwise:

    u_i(t+1) = λ v_i(t) + I_i(t) - a_i(t)
    s_i(t+1) = 1 if u_i(t+1) >= θ_i, else 0
    v_i(t+1) = R if s_i(t+1)=1, else u_i(t+1)
    a_i(t+1) = ρ a_i(t) + β s_i(t+1)

After a spike, q_i is set to R steps. All inputs and state values must be finite. Parameters are validated at construction.

## 3. Synaptic state and STDP-inspired update

A directed synapse j→i stores:

- w_ij: bounded weight
- x_j: presynaptic eligibility trace
- y_i: postsynaptic eligibility trace

Trace dynamics use decay γ ∈ (0,1):

    x_j ← γ x_j
    y_i ← γ y_i

For a presynaptic spike p and postsynaptic spike q in the current time step:

    if p=1: w_ij ← w_ij - A_minus y_i; x_j ← x_j + 1
    if q=1: w_ij ← w_ij + A_plus x_j; y_i ← y_i + 1

    w_ij ← clip(w_ij, w_min, w_max)

This ordering makes a causal pre-before-post pair potentiate the connection and a post-before-pre pair depress it. The implementation is a discrete pair-trace approximation, not a detailed biophysical synapse. Weight bounds are mandatory.

## 4. Network execution

At each discrete step:

1. Sum external current and incoming synaptic current from the previous step's spikes.
2. Advance all neurons.
3. If learning is enabled, update synaptic traces and weights using the current step's spikes.
4. Record the input, spike output, learning-enabled flag, and tick in the experience log.
5. Replace the previous-spike vector.

Using previous-step spikes for synaptic current makes transmission explicitly one simulation step delayed and avoids iteration-order dependence.

Evaluation mode sets `learn: false`: neurons still process input and produce spikes, but synaptic weights and eligibility traces are frozen. This prevents a test probe from modifying the learned model it is measuring.

## 5. Stability conditions and safeguards

- Membrane leak is strictly between zero and one.
- Threshold is positive and all currents are finite.
- Membrane potential resets on firing.
- Refractory steps prevent immediate repeated firing.
- Adaptation decays and is bounded by finite spike history.
- Synaptic weights are clipped to configured finite bounds.
- STDP rates and trace decay are finite and non-negative; trace decay is below one.
- Network size and connection count are explicit; no unbounded connection creation occurs.
- Tests check state finiteness, weight bounds, firing behaviour, and causal/anti-causal update direction.

These safeguards establish bounded numerical state for the tested finite simulation; they do not prove global stability for arbitrary future network topologies or learning rules.

## 6. Persistence

SQLite stores:
- tick-by-tick experience events (inputs, spikes and whether learning was enabled);
- the latest complete network snapshot (neuron parameters/state, synapses/traces/weights, tick count and previous spikes).

A fresh network instance can restore the saved snapshot and continue execution. SQLite is the local persistence mechanism; no external service or LLM is required.

## 7. First experiment and falsifiable prediction

Network: two neurons, source and target, with one directed synapse.

- Initial synaptic weight: 0.10
- Target threshold: 1.0
- Training event: source spikes, then target receives a separate teaching pulse and spikes.
- Repeat the causal pairing 12 times with idle intervals to allow trace decay.
- Probe: stimulate source only; target should fire one simulation step later after learning.
- Control: before training, the same source-only probe should not fire target.
- Timing control: a post-before-pre pair should reduce the synaptic weight.
- Evaluation probes run with learning disabled.

The target's teaching pulse is explicit supervision. The experiment tests whether timing-dependent local plasticity stores and later expresses an association.

## 8. Success criteria

1. Single neuron threshold, leak, adaptation and refractory tests pass.
2. Causal timing increases synaptic weight; anti-causal timing decreases it.
3. The pre-training probe does not activate target.
4. The post-training probe activates target without a target teaching pulse.
5. Weight remains within configured bounds and all tested states remain finite.
6. Saved state reloads with equivalent weights and reproduces the learned probe.
7. All tests and the demo run on CPU with Node.js built-ins only.

## 9. Known limitations

- The input is already a discrete event/current; no vision, audio, language or sensor encoder exists.
- Only a two-neuron association is demonstrated.
- The target receives an externally supplied teaching spike during training.
- No autonomous reward discovery, predictive coding, concept formation, causal inference or generalisation is claimed.
- STDP parameters are hand-selected for this controlled experiment and require parameter sweeps and baselines before broader conclusions.
