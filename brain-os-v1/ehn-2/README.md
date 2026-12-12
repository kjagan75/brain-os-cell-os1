# EHN-2 — Mathematical Model Review and Validation

Status: review and baseline-validation stage  
Reference implementation: EHN-1 (frozen; do not modify)  
Runtime: Node.js 24, built-in test runner, no external dependencies

## Purpose

EHN-2 is a separate validation layer for the mathematical assumptions and behaviours of EHN-1. It does not replace, patch, or extend EHN-1. The first increment validates the existing equations against explicit recurrence relations and boundary conditions. Only after this evidence exists will candidate improvements be implemented in separate EHN-2 modules.

## Run

From this directory:

```bash
npm test
npm run sensitivity
npm run stdp:discrimination
npm run stdp:candidates
npm run stdp:heldout
npm run stdp:association
npm run stdp:resources
npm run stdp:retention
npm run network:e2e
```

The tests import EHN-1 as a read-only reference. They do not write to its source files or data.

## Parameter sensitivity

The deterministic first sweep changes one control at a time across low, nominal and high values: leak, threshold, adaptation decay/increment, refractory steps, STDP rates, trace decay, event interval and input amplitude. It records firing, membrane/adaptation extrema, weight range/saturation, trace state, and descriptive runtime/heap observations for 10/100/500 neuron-synapse pairs. The declared stimulus is a nonnegative pulse train bounded by 2.0; the report includes a conservative signed-potential bound accounting for adaptation and does not claim stability outside that envelope. The runner prints a Markdown report; use `npm run sensitivity -- --write` to write `docs/SENSITIVITY-RESULTS.md` locally.

## Next STDP experiment

`src/stdp-discrimination.mjs` compares repeated correlated and anti-correlated event pairs at delays 1, 2, 4, 8 and 16, plus independent 5% spike trains. It uses 20 deterministic seeds and the unchanged EHN-1 `PlasticSynapse`. It reports mean/final weight and saturation; the current result shows strong independent-stream drift (see [STDP discrimination results](docs/STDP-DISCRIMINATION-RESULTS.md)). It does not change EHN-1 or introduce a new plasticity mechanism.

## Candidate comparison

`npm run stdp:candidates` compares unchanged EHN-1 STDP with balanced potentiation/depression and a balanced rule that treats coincident pre/post events neutrally. All variants use matched deterministic seeds and schedules. The balanced-neutral candidate reduced independent-stream drift in the first experiment but is not approved pending a second held-out event distribution; see [candidate results](docs/STDP-CANDIDATE-RESULTS.md). These are EHN-2 experiments only; the EHN-1 reference remains frozen.

## Held-out validation

`npm run stdp:heldout` checks the balanced-neutral candidate against the unchanged baseline at independent event rates of 1%, 5%, 10% and 20%, and paired correlated/anti-correlated delays of 1, 4 and 8. The candidate remains experimental until this second event distribution passes and a further task demonstrates useful learning.

## Relevant-versus-distractor task

`npm run stdp:association` tests whether a synapse can strengthen a periodically paired relevant input while suppressing an independent distractor. It compares a static control, unchanged EHN-1 and the balanced-neutral candidate across 20 seeds. The candidate passed relevant-versus-distractor and A→B→A retention tasks across 20 seeds (see [task results](docs/ASSOCIATION-DISCRIMINATION-RESULTS.md) and [retention results](docs/ASSOCIATION-RETENTION-RESULTS.md)). Keep it optional within EHN-2 only; EHN-1 remains frozen. SQLite and runtime evidence is in [candidate persistence/resource results](docs/CANDIDATE-PERSISTENCE-RESOURCE-RESULTS.md).

## Candidate persistence and runtime

The candidate can be saved/restored through `BalancedNeutralSynapseStore` in SQLite. `npm run stdp:resources` compares its update-loop runtime with the frozen EHN-1 synapse at 10/100/500 synapses. This is a microbenchmark, not a whole-network or memory-sizing claim.

## A→B→A retention

`npm run stdp:retention` carries the same two synapses across A training, B training and A-return without resets or replay. It compares static, EHN-1 baseline and balanced-neutral candidate across 20 seeds. This is a focused retention test, not a general continual-learning claim.

## Candidate network end-to-end

`npm run network:e2e` uses the EHN-1 neuron and event-loop implementation with the EHN-2 balanced-neutral synapse. It trains A against a target while B is an independent distractor, then probes each input with learning disabled. Candidate snapshots include a rule identifier and reject EHN-1 snapshots rather than silently restoring with the wrong rule.

## Current decision

No new neuron types are approved yet. Candidate mechanisms (homeostasis, inhibition, dendritic compartments, reward modulation and recurrent sequence state) remain hypotheses. Each must earn inclusion through controlled ablation against simpler baselines.

See:
- [Mathematical review](docs/MATHEMATICAL-REVIEW.md)
- [Validation plan](docs/VALIDATION-PLAN.md)
- [Evidence tracker](docs/RESULTS.md)

EHN-2 is a research prototype, not a claim of biological realism, autonomous intelligence or AGI.
