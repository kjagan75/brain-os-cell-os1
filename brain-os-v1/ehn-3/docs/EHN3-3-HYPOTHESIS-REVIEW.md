# EHN-3.3 — Homeostasis Hypothesis and Mathematical Design Review

Status: hypothesis review completed; mathematical design specification is the next task. No EHN-3.3 implementation is authorised by this document.
Branch: `brain-os-ehn-3-homeostasis`.

## 1. Purpose

EHN-3.3 investigates a different hypothesis from EHN-3.1. The objective is not to minimise total firing or force a fixed firing rate. It is to regulate unstructured background activity while preserving meaningful input responses and restoring sensitivity after sustained stimulation.

EHN-3.1 remains an experimental candidate rejected for the tested signal-preservation task. EHN-3.2 supplies the negative validation evidence. Neither implementation nor its evidence is to be overwritten.

## 2. Review conclusions

### 2.1 What should a neuron regulate?

Primary target: background activity / baseline excitability, not total firing.

Total firing is an outcome, not the direct control objective. Suppressing all firing can remove useful signals. Prediction error may be useful as a higher-level signal, but relying on it as the sole homeostatic variable assumes a prediction model and risks suppressing novelty.

The neuron should tolerate increased firing when supported by meaningful input evidence.

### 2.2 How can useful signals be distinguished from irrelevant activity?

Input intensity alone is insufficient. Candidate evidence dimensions are:

- Temporal coherence: whether input forms a structured pattern over time.
- Cross-input agreement: whether multiple connected inputs support a common event.
- Learned relevance: whether existing synaptic knowledge associates the pattern with a useful outcome or context.

These dimensions must remain conceptually distinct until a mathematical design specifies how they are measured and combined. A neuron cannot determine absolute usefulness without context or learning signals. Correlated noise is a known confound and must be explicitly tested.

### 2.3 How should sensitivity recover after sustained stimulation?

Background regulation and sensitivity recovery should be separate processes with different time scales.

- Background regulation should adapt gradually to ongoing unstructured activity.
- Recovery should respond when sustained stimulation subsides and restore sensitivity promptly.
- Recovery must be measured independently of average firing rate.

The design must avoid a slowly decaying activity estimate leaving the neuron insensitive after the input has returned to baseline.

### 2.4 Can signal preservation improve without increasing false positives?

This remains an empirical hypothesis, not an established result.

A candidate architecture may separate:
1. a background path that estimates unstructured activity and regulates baseline excitability; and
2. a signal-evidence path that evaluates temporal coherence, cross-input agreement and learned relevance.

The response mechanism must specify how these paths interact. Additional signal evidence must not automatically increase responses to correlated noise. False-positive rate is a first-class acceptance metric.

### 2.5 Can the mechanism remain lightweight?

The target is a small, bounded state per neuron, potentially including:
- background activity estimate;
- bounded recent-input/coherence state;
- sensitivity state;
- recovery state;
- compact signal-evidence accumulator.

Candidate updates may use moving averages, bounded counters and simple decay. These are design constraints, not final selected equations. No large neural network, embedding model, per-neuron database or expensive prediction model should be introduced into the neuron loop.

## 3. Mathematical model design requirements

The final equations are deliberately not fixed in this hypothesis review. The next design specification must define:

1. A background estimator (B_t), including its update rule, time constant, bounds and response to changing baseline input.
2. A signal-evidence estimator (S_t), with explicit definitions for temporal coherence, multi-input agreement and optional learned relevance.
3. A sensitivity/recovery state (R_t), with separate adaptation and recovery time scales and bounded behaviour.
4. A response equation showing how (B_t), (S_t), (R_t), membrane state and refractory state interact.
5. Update order, initialisation, numerical stability, parameter units and parameter constraints.
6. Per-neuron time and memory complexity, including the cost as the number of input connections grows.
7. Ablations that isolate the contribution of each mechanism.

Do not reuse the EHN-3.1 adaptive-threshold equation as the central mechanism with only retuned coefficients. Any threshold use must be justified as a distinct, independently evaluated component.

## 4. Required experimental design

The candidate must be compared against the frozen EHN-1 reference and retained EHN-3.1 evidence. Use matched deterministic input streams and separate development and held-out seeds. Do not tune against held-out data.

Required scenarios:
- stationary background noise;
- changing background intensity;
- weak meaningful signals;
- strong meaningful signals;
- meaningful signals with low repetition / irregular timing;
- temporally coherent but irrelevant noise;
- correlated noise across multiple inputs;
- sustained high stimulation followed by weak meaningful probes;
- mixed signal and background activity.

Required metrics:
- signal detection / recall;
- false-positive rate;
- precision where signal prevalence makes it meaningful;
- post-stimulation detection and recovery delay;
- background-driven firing;
- useful-signal response latency;
- total firing as a diagnostic, not the sole objective;
- CPU cost and stable allocation or per-neuron memory estimates.

Report seed-level distributions and confidence intervals. Define acceptance margins before held-out evaluation. A candidate must preserve signal detection and recovery, avoid a material false-positive increase, show a meaningful background-control benefit, and meet the resource budget. Ambiguous results are inconclusive, not success.

## 5. Main risks and falsification conditions

- Correlated noise may look like multi-input agreement.
- Repetition-based evidence may miss irregular but meaningful signals.
- Learned relevance may reinforce an early false association.
- Background estimates may absorb weak persistent signals.
- Recovery may be too slow or may cause transient false positives.
- Extra state may create unacceptable memory or CPU cost.

Reject or redesign the hypothesis if it cannot distinguish meaningful signals from matched correlated-noise controls, if it increases false positives, if it impairs post-stimulation recovery, or if its overhead is disproportionate to measured benefit.

## 6. Preservation and implementation gate

- EHN-1 remains frozen and read-only.
- EHN-3.1 implementation remains unchanged and preserved as a rejected experimental candidate for this task.
- EHN-3.2 protocol and results remain unchanged as validation evidence.
- `main` remains untouched.
- No merge, promotion, or EHN-3.3 code implementation is authorised by this review.

**Gate:** Complete and review the mathematical design specification, including equations, parameter definitions, complexity analysis, ablations and acceptance criteria. Only after explicit design approval should a separate implementation increment begin.

## 7. Decision

The homeostasis hypothesis review is complete. The next permitted work is the EHN-3.3 mathematical model design specification. This is a design activity only; it is not implementation approval.
