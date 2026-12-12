# EHN-3.2 — Signal-Preserving Homeostasis Validation

Status: implemented and executed successfully; see `RESULTS.md` for measured development and held-out results.
Branch: `brain-os-ehn-3-homeostasis`.

## Question

Does the EHN-3.1 adaptive-threshold candidate reduce irrelevant activity while preserving responses to a known signal, including after sustained high activity?

This increment evaluates the existing EHN-3.1 mechanism. It does not add or tune a new neuron mechanism.

## Frozen comparison set

- EHN-1: imported from the frozen EHN-1 implementation.
- LIF: same EHN-1 recurrence with adaptation increment disabled.
- EHN-3.1: existing bounded adaptive-threshold candidate, parameters held fixed.

All variants receive matched deterministic input streams per seed. Development and held-out seed ranges are disjoint. Parameters are fixed before held-out evaluation; held-out results are not used for tuning.

## Protocol

- Development: seeds 1–20.
- Held-out: seeds 1001–1030.
- Signal detection: 300 background ticks, then 30 known pulses at fixed intervals; a response within three ticks counts as a hit.
- Background: 0.2 current with deterministic bounded noise; signal pulse amplitude 1.4.
- Recovery: 300 ticks of high input, followed by 20 low-background signal probes.
- Same fixed EHN-3.1 parameters as the EHN-3.1 benchmark.
- Metrics: signal detection rate, background false-positive rate, post-high detection rate, recovery delay in probe opportunities, overall firing rate, descriptive CPU time and process heap delta.
- 95% intervals are normal-approximation intervals across seed-level rates; CPU and heap measurements are descriptive only.

## Decision rules

EHN-3.1 is not accepted merely because it fires less. It must preserve held-out signal detection relative to frozen EHN-1, reduce false positives or demonstrate another meaningful benefit, and recover useful sensitivity after high activity. A clear loss in signal detection or recovery is grounds to reject the current controller. Mixed or overlapping results mean inconclusive, not success.

No parameter tuning is permitted on held-out seeds. If a future parameter change is justified, define it using development data only and create a fresh held-out protocol.

## Scope and limitations

This is a small synthetic single-neuron test. It does not demonstrate learned representations, network-level information processing, biological realism, general intelligence or AGI. The confidence intervals are descriptive. The heap delta is noisy and should not be interpreted as a stable memory-cost estimate.
