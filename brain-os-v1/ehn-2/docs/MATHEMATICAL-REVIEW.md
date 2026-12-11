# EHN-2 Mathematical Model Review

Date: 2026-12-11  
Reference: `brain-os-v1/ehn-1/src/engine.mjs`  
Status: initial code-and-equation review; validation tests are a separate deliverable  
Preservation rule: EHN-1 source and historical results remain unchanged.

## 1. Executive assessment

EHN-1 is a reasonable small discrete-time spiking-association prototype. Its equations are implementable, bounded under the stated parameter constraints and useful as a controlled baseline. They are not yet sufficiently validated to serve as a general neural learning foundation.

The largest gap is evidence, not a missing neuron type. EHN-1 has eight original tests, but these do not establish robust parameter ranges, stable behaviour under a documented input envelope, useful firing-rate regulation, superiority over simpler models, or generalisation.

**Decision:** retain EHN-1 unchanged; validate its mathematical contract; then compare isolated candidate mechanisms. Do not label the current equations as biologically realistic or generally optimal.

## 2. Existing neuron model

State for neuron i at discrete time t:

- (v_i(t)): membrane potential
- (a_i(t)): adaptation current
- (q_i(t)): remaining refractory steps
- (s_i(t)in{0,1}): spike output

Outside the refractory period:

[
u_i(t+1)=\lambda v_i(t)+I_i(t)-a_i(t)
]

[
s_i(t+1)=\mathbb{1}[u_i(t+1)\geq\theta]
]

[
v_i(t+1)=
\begin{cases}
R & s_i(t+1)=1\\
u_i(t+1) & s_i(t+1)=0
\end{cases}
]

[
a_i(t+1)=\rho a_i(t)+\beta s_i(t+1)
]

During a refractory step, the implementation suppresses firing, decrements q, resets v to R and decays a by rho.

### Assessment

- (0<\lambda<1) gives a leaky discrete recurrence. It is not a continuous-time membrane equation unless a time-step interpretation and parameter mapping are supplied.
- (0\leq\rho<1), (\beta\geq0) make adaptation decay between spikes and increase after spikes.
- For bounded input (|I(t)|\leq I_{max}), reset magnitude (|R|\leq R_{max}), and finite parameters, membrane state has a finite bound. In the non-spiking recurrence, a conservative bound is ( |v|\leq\max(|v_0|, (I_{max}+A_{max})/(1-\lambda)) ), where (A_{max}) bounds adaptation.
- With nonnegative adaptation increment and initial adaptation, (a\) is bounded above by the larger of its initial value and (\beta/(1-\rho)). The current constructor accepts any finite initial adaptation, including negative values; this is a contract ambiguity, not a reason to alter EHN-1.
- Refractory duration is measured in discrete update steps. The effective delay must be stated when a simulation maps steps to physical time.
- The model does not define input normalization, a target firing rate, neuron-specific time constants or a biologically calibrated unit system.

### Required validation

1. Verify the recurrence numerically for subthreshold, threshold, adaptation and refractory cases.
2. Test zero and extreme legal parameter boundaries.
3. Test long sequences under a stated bounded-input envelope, not arbitrary finite values.
4. Sweep input amplitude, leak, threshold, adaptation decay/increment and refractory duration.
5. Report firing rate, spike count, mean/maximum potential and adaptation—not only pass/fail.

## 3. Existing synapse and plasticity model

Each directed synapse stores weight (w), presynaptic trace (x), postsynaptic trace (y). At each update:

[
x\leftarrow\gamma x,\qquad y\leftarrow\gamma y
]

If pre spikes, depression uses the decayed postsynaptic trace and then increments x:

[
w\leftarrow w-A_-y,\qquad x\leftarrow x+1
]

If post spikes, potentiation uses the now-current presynaptic trace and then increments y:

[
w\leftarrow w+A_+x,\qquad y\leftarrow y+1
]

Finally:

[
w\leftarrow\operatorname{clip}(w,w_{min},w_{max})
]

### Assessment

- The trace decay and clipping are straightforward and numerically bounded for valid finite inputs and parameters.
- The order of operations is part of the mathematical model. A simultaneous pre/post spike decays traces, increments x, then potentiates using that newly incremented x. Therefore coincident spikes potentiate by (A_+) before clipping (assuming no other trace contribution).
- A pre spike followed by a post spike produces potentiation; post followed by pre produces depression. The amount depends on trace decay and event interval.
- The rule is a discrete pair-trace STDP approximation, not a general biological synapse model.
- The current synapse permits a negative minimum weight if explicitly configured, but the network has no separate excitatory/inhibitory polarity contract.
- Trace state is frozen when network learning is disabled; this should remain an explicit evaluation invariant.

### Required validation

1. Exact numerical tests for pre-before-post, post-before-pre and coincident events.
2. Trace decay versus event interval.
3. Weight saturation at both bounds.
4. Repeated correlated and uncorrelated spike patterns.
5. Learning-disabled probes preserve weights and traces exactly.
6. Parameter sweeps for (A_+), (A_-), (\gamma), initial weight and event spacing.

## 4. Network execution and timing

The network computes synaptic current from the previous step's spike vector, advances neurons, then updates synapses from current spikes. This gives one simulation-step synaptic transmission delay and avoids neuron insertion-order dependence for incoming current.

The implementation should be tested for:
- one-step transmission delay;
- equivalent outcomes when neuron insertion order changes;
- no weight/trace changes with `learn: false`;
- repeatable snapshot restore.

The event log records every step, while the snapshot stores current neuron/synapse state and prior spikes. The persistence tests cover a small network; scale, crash consistency and long-run database growth remain unmeasured.

## 5. Evidence already available

- EHN-1 two-neuron supervised association: 8 original tests passed; weight rose from 0.1000 to 1.3083 after 12 supplied causal training pairs; source-only probe fired after training and after SQLite restore.
- Chess ablation: four variants reached the same held-out ceiling (mean reward 9.0 and optimal-action rate 100%). This task cannot establish a neuron-dynamics advantage.
- Hidden-world prediction comparison: EHN dynamic MAE 0.10914 and stateless EHN MAE 0.10076, versus ordinary online linear MAE 0.07979. This is negative evidence against assuming the current EHN dynamics improve prediction on that task.

These results are retained as-is. They do not establish that EHN-1 is useless; they show that its benefit is task-dependent and currently unproven beyond a small supervised association.

## 6. Candidate improvements — hypotheses, not commitments

| Candidate | Hypothesis | First test | Add only if |
|---|---|---|---|
| Homeostatic threshold / firing-rate control | Prevents silent or overactive units across changing input scales | Input-amplitude sweep; measure firing-rate stability | Improves stable coding without harming response |
| Inhibitory / competitive connections | Produces sparse, differentiated representations | Overlapping-pattern separation task | Improves held-out separation versus no inhibition |
| Eligibility trace + delayed reward modulation | Assigns credit to earlier activity after delayed outcomes | Delayed-reward sequence task | Beats immediate-supervision and shuffled-reward controls |
| Dendritic compartments | Represents nonlinear combinations of input groups | Held-out compositional interaction task | Beats matched parameter-count linear/somatic model |
| Recurrent temporal state | Learns order and context | Sequence prediction with held-out permutations | Beats feed-forward and shuffled-sequence controls |

A candidate may be a network or synapse mechanism rather than a new neuron class. Do not create a new class merely to represent a known mechanism.

## 7. Explicit non-goals for this review

- No changes to EHN-1.
- No immediate introduction of five new neuron types.
- No biological-realism claim.
- No language-specific code or Thirukkural training.
- No claim of autonomous concept discovery, semantic understanding or AGI.

## 8. Review conclusion

EHN-1 is acceptable as a frozen baseline and small proof of supervised temporal association. It is not yet a validated general-purpose neuron model. EHN-2 must first strengthen the mathematical test coverage and quantify the operating envelope. Only then should a minimal candidate improvement be implemented and compared under identical, non-ceiling tasks.
