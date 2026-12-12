# EHN-3 — Independent Neuron Adaptation Experiments

Status: EHN-3.1 rejected for the tested signal-preservation task; EHN-3.2 validation complete; EHN-3.3 v0.1 preserved as the original prototype; EHN-3.3.1 separate evidence pathways implemented; EHN-3.3.2 matched development comparison added (results pending workflow).
Branch: `brain-os-ehn-3-homeostasis`.

## Preservation contract

- EHN-1 is a read-only reference. Do not edit its source, tests, package, docs or historical results.
- EHN-2 implementation and evidence are retained unchanged by EHN-3 work.
- EHN-3.1 implementation remains unchanged.
- EHN-3.2 protocol and results remain unchanged.
- EHN-3.3 v0.1 source, tests, smoke runner and mathematical specification remain unchanged as a historical comparator.
- Do not merge this branch or modify `main` without explicit review and approval.

## EHN-3.3.1 separate evidence pathways

Design: `docs/EHN3-3-1-EVIDENCE-MODEL-REVISION.md`.

Implementation: `src/separate-evidence-neuron.mjs`.
Tests: `test/separate-evidence-neuron.test.mjs`.

The candidate has separate single-channel, multi-channel and temporal positive evidence pathways. Common-mode activity is tracked independently as a diagnostic feature and does not directly veto signals. The three positive pathway scores are combined using a bounded OR-style gate. Background and recovery equations are held constant from v0.1 to isolate the evidence-model change.

This is implementation verification only. It is not scientific acceptance. Coefficients are provisional; no held-out evaluation or tuning is authorised. Compare against frozen EHN-1 and existing EHN-3.3 v0.1 using development-only tests before freezing a candidate and acceptance margins.

## Run

Node.js 24:

```bash
npm test
npm run experiment
npm run experiment:validation
npm run experiment:ehn33
npm run test:ehn331
```

## EHN-3.3.2 matched development comparison\n\nProtocol: `docs/EHN3-3-2-DEVELOPMENT-COMPARISON.md`. Runner: `src/run-ehn332-comparison.mjs`. Run with `npm run experiment:ehn332`. Compares EHN-1, EHN-3.3 v0.1 and EHN-3.3.1 on matched development inputs over four scenarios and 20 seeds. It is not held-out evaluation or scientific acceptance.\n\n## EHN-3.2 validation

See `docs/EHN3-2-VALIDATION.md` and `docs/RESULTS.md` for the historical protocol and evidence. EHN-3.2 results are preserved and are not to be reused for tuning.

## Scientific status

Lower total firing alone is never acceptance. Required evidence includes signal recall, false-positive rate, weak and single-channel signal preservation, correlated signal/noise discrimination, post-stimulation recovery, latency, CPU and memory cost. Held-out data may only be accessed after the candidate, calibration procedure and numerical acceptance margins are frozen.
