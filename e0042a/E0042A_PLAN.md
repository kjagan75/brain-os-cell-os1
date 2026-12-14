# E004.2A — Neuron/Synapse State and Deterministic Activation Wave

## Purpose
Define and test the smallest executable cognitive activation substrate for BRAIN-OS. This is a deterministic computational abstraction, not a biological neuron simulation and not evidence of consciousness or AGI.

## Relationship to the canonical E004 roadmap
The roadmap labels E004.2 as Knowledge Classification. E004.2A is the separately tracked activation-engine foundation explicitly called out by the E004.1G abstraction/cache contract. It does not silently replace or complete the classification objective; classification must remain visible as a separate E004.2 work item and be reconciled in the roadmap before E004.2 is accepted.

## Scope
- Stable neuron identity and bounded activation state.
- Stable directed synapse identity with signed weight.
- Explicit excitatory/inhibitory semantics.
- Synchronous, deterministic wave updates from an immutable prior-wave snapshot.
- Threshold-based firing, activation decay, external stimulation and inhibition.
- Deterministic event trace and reproducibility tests.
- Pure Node.js 20 implementation; no LLM, database, network or GPU dependency.

## State model
Neuron:
`{ id, activation, threshold, decayRate }`
- activation, threshold and decayRate are finite numbers in [0, 1].
- A neuron fires in a wave when its activation at the start of that wave is greater than or equal to threshold.
- Decay is applied to the neuron's prior activation before new inputs are added.

Synapse:
`{ id, from, to, kind, weight }`
- kind is `excitatory` or `inhibitory`.
- weight is finite and in (0, 1].
- excitatory contributes a positive signal; inhibitory contributes a negative signal.
- Synapses are directed; endpoints must exist; IDs are unique.

## Deterministic wave contract
For every wave:
1. Read all neuron activations from the same immutable prior-wave snapshot.
2. Select firing source neurons using the threshold rule.
3. For each target, calculate: `clamp(priorActivation * (1 - decayRate) + externalStimulus + Σ(sourceActivation * signedWeight), 0, 1)`.
4. Only firing sources propagate; all contributions use prior-wave activation, never partially updated values.
5. Apply all next activations together (synchronous update).
6. Sort neuron, synapse and trace output by stable IDs.
7. Emit a trace containing fired neurons and per-target contributions so the result is auditable.

External stimulus is a non-negative finite value in [0, 1], keyed by neuron ID. Unknown neuron IDs are rejected. The result is deterministic for the same initial state, graph and stimulus.

## Explicit non-goals
No weight learning, plasticity, memory classification, semantic retrieval, stochastic noise, asynchronous execution, cluster scheduling, biological fidelity, LLM dependency or autonomous goal setting. Those belong to later experiments and require separate contracts.

## Acceptance criteria
- Reject malformed/duplicate neurons and synapses, invalid ranges, invalid kinds and missing endpoints.
- Prove excitatory propagation and inhibitory suppression.
- Prove threshold semantics and decay.
- Prove synchronous updates (no same-wave cascading through a newly activated neuron).
- Prove order-independent deterministic results and stable traces.
- Prove repeated runs from identical input yield byte-equivalent canonical results.
- Prove the engine does not mutate caller-owned inputs.
- Include bounded multi-wave execution with a hard maximum and explicit stop reason.
- Run Node.js test suite in CI and preserve source commit and test evidence.

## Next stages
E004.2B must define knowledge classification without conflating classification with activation state. A later wave/activation milestone may introduce plasticity only after an explicit learning rule and baseline are pre-registered.
