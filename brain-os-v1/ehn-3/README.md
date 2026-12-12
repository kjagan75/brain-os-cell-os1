# EHN-3 — Independent Neuron Adaptation Experiments

Status: EHN-3.1 implementation started; experimental, not validated.
Branch: `brain-os-ehn-3-homeostasis`.

## Preservation contract

- EHN-1 is a read-only reference. Do not edit its source, tests, package, docs or historical results.
- EHN-2 implementation and evidence are retained unchanged by EHN-3 work.
- EHN-3.1 code lives only in this directory and on its own branch.
- Do not merge this branch or modify `main` without explicit review and approval.

## EHN-3.1 hypothesis

A neuron with a slowly adapting firing-rate estimate and bounded adaptive threshold can regulate its firing under changing input intensity better than a fixed-threshold neuron, without suppressing responses to informative inputs.

The candidate is deliberately one mechanism: adaptive threshold homeostasis. No inhibition, reward learning, dendrites, recurrent state or new network architecture is included.

## Models compared

1. Frozen EHN-1 neuron with its existing parameters (reference; imported, never modified).
2. Simple leaky integrate-and-fire (LIF) control with adaptation current disabled.
3. EHN-3.1 adaptive-threshold neuron, using EHN-1 membrane, adaptation and refractory dynamics plus a bounded homeostatic threshold.

The candidate changes only the threshold according to its recent firing-rate estimate. Its additional state is the rate estimate and current threshold.

## Run

Node.js 24:

```bash
npm test
npm run experiment
```

## Validation status

Implementation and deterministic unit tests are the first deliverable. The benchmark protocol is predeclared in `docs/EHN3-1-EXPERIMENT.md`. No performance claim is made until the experiment is run and results are recorded.
