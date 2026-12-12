# EHN-3.3 — Mathematical Model Specification (Design v0.1)

Status: user-approved mathematical design v0.1; prototype implementation authorised. Scientific validation remains pending.
Branch: `brain-os-ehn-3-homeostasis`.
Depends on: `EHN3-3-HYPOTHESIS-REVIEW.md`.

## 1. Design objective and boundary

Regulate uncorroborated background drive while retaining responses supported by temporal and multi-input evidence. Provide a separate, fast-release suppression state so sensitivity can recover after sustained uncorroborated stimulation.

This is a candidate computational model, not a claim of biological equivalence or proof of intelligence.

Preservation:
- EHN-1 remains the frozen response-dynamics reference.
- EHN-3.1 remains unchanged as a rejected candidate for the tested task.
- EHN-3.2 protocol and results remain unchanged.
- This document adds no source code and authorises no implementation, merge or promotion.

## 2. Inputs and notation

At discrete tick t, a neuron receives N non-negative normalized presynaptic activity values:

- x_i(t) in [0,1]: activity from afferent i. For a spike-only interface this is 0 or 1.
- w_i >= 0: fixed normalized contribution weight for afferent i, with sum_i w_i = 1. For the first experiment, weights are fixed during each trial; no learning is added.
- a(t) = sum_i w_i x_i(t): normalized aggregate activity in [0,1].
- I_scale > 0: fixed conversion from normalized drive units to the EHN-1 input-current units; it is calibrated once and held fixed across model variants.
- N: number of afferents.

This v0.1 model is specified for non-negative excitatory input. Signed/inhibitory inputs require a separate decomposition and are outside this first candidate.

## 3. Temporal traces and signal-support evidence

Maintain one bounded trace per afferent:

z_i(t+1) = lambda_z z_i(t) + (1 - lambda_z) x_i(t)

where 0 <= lambda_z < 1 and z_i(0) = 0 unless a documented warm-start is used.

Compute two evidence features:

T(t) = sum_i w_i z_i(t)

T is aggregate temporal persistence. It is not, by itself, proof of usefulness.

For N >= 2, define corroboration excluding the strongest single afferent:

C(t) = clamp( (sum_i z_i(t) - max_i z_i(t)) / (N - 1), 0, 1 )

For N = 1, C(t) = 0.

C is a low-cost measure of support beyond one afferent. It is not a statistical independence test. Correlated noise can make C large and must be included as an adversarial test.

Combine the features into a bounded evidence gate:

G(t) = clamp( beta_T T(t) + beta_C C(t), 0, 1 )

with beta_T >= 0, beta_C >= 0 and beta_T + beta_C <= 1.

No learned-relevance term is included in v0.1. Existing EHN-1 synaptic weights are treated only as fixed input contribution weights, not as semantic relevance labels. A later learned-relevance extension would require an explicit teaching/outcome signal and its own ablation.

Interpretation: G is a provisional signal-support score. It must not be called a probability or a guarantee that an event is meaningful.

## 4. Slow background estimator

Maintain B(t) in [0,1], in the same normalized drive units as a(t). Update it only when the evidence gate is below a conservative freeze threshold tau_G:

If G(t) < tau_G:
  B(t+1) = clamp(B(t) + eta_up max(0, a(t)-B(t))
                          - eta_down max(0, B(t)-a(t)), 0, 1)
Else:
  B(t+1) = B(t)

Parameter constraints:
- 0 < eta_up < 1
- 0 < eta_down < 1
- eta_down > eta_up for faster downward baseline release
- 0 < tau_G < 1

Initial value B(0) must be established from a declared calibration interval containing background-only input. Do not initialise from signal-bearing or held-out data.

Rationale: freeze baseline learning when the signal-support gate is high, reducing the risk that a persistent supported signal is absorbed into the background estimate. Risk: a false-positive G can freeze the baseline; weak or irregular meaningful signals may not reach tau_G. Both cases must be tested.

## 5. Separate fast-release recovery load

Maintain H(t) in [0, H_max]. H is measured in normalized drive units and represents temporary suppression load caused by sustained activity not supported by the signal-evidence gate.

Define excess uncorroborated drive:

u(t) = (1 - G(t)) max(0, a(t) - B(t) - delta_H)

Update:

If u(t) > 0:
  H(t+1) = min(H_max, H(t) + eta_load u(t))
Else:
  H(t+1) = rho_release H(t)

where:
- delta_H >= 0 is an excess-activity deadband;
- eta_load > 0 is the load accumulation rate;
- 0 <= rho_release < 1 is the fast release factor;
- H_max > 0 is a strict upper bound.

The release time constant is distinct from the slower B estimator. When uncorroborated activity falls back to baseline, H decays geometrically. Its half-life in ticks is ln(0.5)/ln(rho_release), for 0 < rho_release < 1. If rho_release = 0, release is immediate.

This is a recovery-load hypothesis, not a guarantee of rapid recovery: H can still suppress a weak signal if G fails to recognise it. The post-stimulation weak-signal test is therefore mandatory.

## 6. Background compensation and EHN-1 response dynamics

Convert normalized activity to EHN-1 current units using the fixed scale: I_raw(t) = I_scale a(t). Define the compensated input:

I_eff(t) = I_scale max(0, a(t) - (1 - G(t)) [B(t) + H(t)])

The gate protects input when signal-support evidence is high; otherwise estimated background and temporary recovery load are subtracted.

Feed I_eff into the existing EHN-1 membrane, adaptation and refractory recurrence, unchanged:

If refractory_remaining(t) > 0:
  preserve EHN-1 refractory behaviour and emit no spike.
Else:
  V_candidate(t+1) = leak * V(t) + I_eff(t) - A(t)
  spike(t) = 1 if V_candidate(t+1) >= theta_EHN1, else 0
  on spike: reset potential and update adaptation exactly as EHN-1;
  without spike: retain candidate potential and decay adaptation exactly as EHN-1.

The EHN-1 threshold theta_EHN1 is fixed. EHN-3.3 v0.1 does not introduce an adaptive threshold. The exact call/update order must match EHN-1, with only the external current replaced by I_eff. EHN-1 source is imported read-only; do not edit it.

## 7. Per-tick update order

Use a deterministic order to avoid accidental look-ahead:

1. Read x_i(t) and compute a(t).
2. Compute T(t), C(t), and G(t) from traces z_i(t) as they stood at the start of tick t.
3. Compute I_eff(t) using B(t), H(t), and G(t).
4. Advance the EHN-1 response dynamics once using I_eff(t).
5. Update z_i(t+1).
6. Update B(t+1) using G(t) and a(t).
7. Update H(t+1) using G(t), a(t), and B(t).

The first tick uses initial states. No feature may use future input or future spike outcomes. State serialization must include z_i, B and H, with a versioned rule identifier.

## 8. Parameters and calibration policy

Parameters:
- I_scale: fixed positive conversion factor from normalized drive to EHN-1 current units;
- lambda_z: temporal trace persistence;
- beta_T, beta_C: evidence feature weights;
- tau_G: baseline-freeze threshold;
- eta_up, eta_down: slow baseline adaptation rates;
- delta_H: uncorroborated excess deadband;
- eta_load: recovery-load accumulation rate;
- rho_release: recovery-load release factor;
- H_max: recovery-load cap;
- B(0), z_i(0), H(0): initial states.

No numeric coefficient values are accepted by this specification. I_scale must be fixed from the input encoding before model comparison and must be identical across variants. Other coefficients must be selected on development seeds only, with ranges and calibration protocol recorded before held-out evaluation. A simple parameter sweep is permitted only on development data. Held-out seeds must remain untouched until the candidate and decision thresholds are frozen.

## 9. Complexity and memory

For N afferents:
- trace update: O(N) time;
- weighted activity and temporal evidence: O(N) time;
- max and sum for corroboration: O(N) time;
- homeostasis and recovery updates: O(1) time;
- additional state: N trace scalars plus B and H, hence O(N) memory;
- no pairwise matrix, neural network, embedding table or database operation in the neuron tick.

The model is linear in afferent count per tick. The implementation must benchmark time per neuron/tick at multiple N values and report additional bytes per afferent. Runtime must not include logging or persistence overhead in the core neuron measurement.

## 10. Ablations

All ablations use the same inputs, EHN-1 core and seeds:

A. EHN-1 frozen reference: no EHN-3.3 compensation.
B. Background-only: G = 0 and H = 0; isolate B compensation.
C. Evidence-gate only: use G, but H = 0; isolate signal-supported baseline freeze/protection.
D. Recovery-load only: use H with G = 0; isolate fast-release suppression.
E. Full v0.1: B + G + H.
F. Full model without cross-input feature: beta_C = 0.
G. Full model without temporal feature: beta_T = 0.

These controls establish whether each component contributes. EHN-3.1 is retained as historical comparison, not retuned or rewritten.

## 11. Required test matrix

- stationary independent background noise;
- background intensity step-up and step-down;
- weak and strong meaningful signals;
- low-repetition and irregular meaningful signals;
- single-afferent signals;
- temporally coherent irrelevant input;
- correlated noise across afferents (including common-mode and partially correlated cases);
- sustained high uncorroborated stimulation followed by weak probes;
- mixed signal and background;
- signal prevalence variation to expose precision/false-positive trade-offs.

Use matched input streams across all variants. Split by seed and, where possible, by noise-generation regime. Development and held-out sets must be disjoint. Do not reuse the EHN-3.2 held-out seeds for tuning or claim a fresh independent test from them.

## 12. Metrics and acceptance gates

Primary metrics:
- signal recall/detection rate;
- false-positive rate per background opportunity;
- precision at declared signal prevalence;
- post-stimulation recall and first-hit recovery delay;
- weak/irregular/single-input signal recall;
- background-only spike rate;
- useful-signal response latency.

Secondary metrics:
- total firing rate (diagnostic only);
- CPU nanoseconds or microseconds per neuron/tick;
- additional state bytes per neuron and bytes per afferent;
- seed-level variability and confidence intervals.

Before held-out execution, declare numerical non-inferiority margins for recall and recovery, maximum tolerable false-positive increase, minimum background reduction, and resource budget. The candidate passes only if:
1. signal recall and post-stimulation recall meet non-inferiority margins against EHN-1;
2. false-positive rate does not exceed the predeclared margin;
3. background-only activity is meaningfully reduced;
4. irregular, weak and single-input signal tests do not reveal unacceptable suppression;
5. the full model outperforms relevant ablations on the intended trade-off;
6. CPU and memory overhead stay within the declared budget.

If correlated noise produces high G and false positives, or weak signals are subtracted as background, the hypothesis must be revised or rejected. Overlapping or ambiguous evidence is inconclusive, not success. Lower total firing alone is never acceptance.

## 13. Known limitations

- Multi-input agreement is not the same as statistical independence or semantic usefulness.
- Correlated noise can pass the evidence gate.
- Single-input meaningful signals receive no cross-input corroboration.
- Fixed synaptic weights do not encode semantic relevance.
- The model is specified for non-negative excitatory activity only.
- The model is a single-neuron mechanism; it does not demonstrate network learning, representation formation, biological realism or AGI.

## 14. Design decision requested

This v0.1 specification was approved by the user for prototype implementation. The implementation must follow these equations; any material equation change requires a separately documented design revision. The following review questions remain scientific risks to be tested:
- the background compensation equation is acceptable;
- the two-feature evidence gate is sufficiently testable despite correlated-noise limitations;
- the recovery-load update is distinct and measurable;
- the O(N) state and compute budget is acceptable;
- the ablations and acceptance gates are sufficient.

Approval record: user approved design v0.1 and authorised the first isolated implementation increment. This approval does not constitute scientific acceptance, held-out validation approval, merge approval or promotion approval.
