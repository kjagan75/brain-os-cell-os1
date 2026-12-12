# EHN-3 — Independent Neuron Adaptation Experiments

Status: EHN-3.1 rejected for the tested signal-preservation task; EHN-3.2 validation complete; EHN-3.3 hypothesis review complete and mathematical design specification is next.
Branch: `brain-os-ehn-3-homeostasis`.

## Preservation contract

- EHN-1 is a read-only reference. Do not edit its source, tests, package, docs or historical results.
- EHN-2 implementation and evidence are retained unchanged by EHN-3 work.
- EHN-3.1 implementation remains unchanged.
- EHN-3.2 adds validation only; it does not change neuron dynamics or tune EHN-3.1.
- Do not merge this branch or modify `main` without explicit review and approval.

## EHN-3.1 hypothesis

A neuron with a slowly adapting firing-rate estimate and bounded adaptive threshold can regulate its firing under changing input intensity better than a fixed-threshold neuron, without suppressing responses to informative inputs.

The candidate is deliberately one mechanism: adaptive threshold homeostasis. No inhibition, reward learning, dendrites, recurrent state or new network architecture is included.

## Models compared

1. Frozen EHN-1 neuron with its existing parameters (reference; imported, never modified).
2. Simple leaky integrate-and-fire (LIF) control with adaptation current disabled.
3. EHN-3.1 adaptive-threshold neuron, using EHN-1 membrane, adaptation and refractory dynamics plus a bounded homeostatic threshold.

## Run

Node.js 24:

```bash
npm test
npm run experiment
npm run experiment:validation
```

## EHN-3.2 validation

See `docs/EHN3-2-VALIDATION.md` for the predeclared protocol and `docs/RESULTS.md` for the evidence record. EHN-3.2 compares signal detection, background false positives and post-high-activity recovery on 20 development and 30 held-out seeds. Parameters are fixed; lower firing alone is not acceptance.

The EHN-3.2 held-out results have been reviewed. The EHN-3.3 hypothesis review is documented in `docs/EHN3-3-HYPOTHESIS-REVIEW.md`. The mathematical model design v0.1 is documented in `docs/EHN3-3-MATHEMATICAL-MODEL.md`. It is ready for technical review only; no EHN-3.3 implementation until that design is explicitly reviewed and approved.
