# EHN-1 Delivery Plan and Evidence Tracker

Status: first end-to-end prototype validated in GitHub Actions  
Priority: learn from experience  
Execution: CPU-first, no external npm dependencies

## Scope

Build and validate one complete vertical slice: neuron dynamics → spike transmission → experience-dependent synaptic change → learned association probe → SQLite save/reload → repeat probe.

Keep this work isolated under `brain-os-v1/ehn-1/`. Do not modify or replace the earlier V1 prototype, CELL-OS work, V0.3.16, existing branches, or main.

## Increments

| ID | Deliverable | Status | Evidence |
|---|---|---|---|
| EHN-1.0 | Mathematical specification and stability safeguards | Complete | SPEC.md |
| EHN-1.1 | Hybrid neuron and bounded STDP network | Complete | 8 automated tests |
| EHN-1.2 | Causal versus anti-causal learning sample | Complete | STDP direction tests; E2E sample |
| EHN-1.3 | SQLite snapshot and experience persistence | Complete | Fresh-instance restore test and demo |
| EHN-1.4 | End-to-end CI and reproducible sample | Complete | Actions run 48852416403: success |
| EHN-1.5 | Parameter sensitivity and baseline comparison | Next | Not started |
| EHN-1.6 | Multi-neuron representation experiment | Future | Held-out evidence required |

## Prototype acceptance evidence

- [x] Neuron threshold, leak, reset, adaptation and refractory behaviour verified.
- [x] Causal pre-before-post pairing strengthens the synapse.
- [x] Anti-causal post-before-pre pairing weakens the synapse.
- [x] Source-only probe does not activate target before training.
- [x] Source-only probe activates target after training without a target teaching pulse.
- [x] Evaluation probes freeze plasticity so the test does not teach the model.
- [x] Weights and tested neuron states remain finite and bounded.
- [x] SQLite snapshot reload preserves learned weight and reproduces the learned probe.
- [x] Automated tests and demo pass on Node.js 24 in GitHub Actions.

## Reproduced sample result

- Initial synaptic weight: 0.1000
- Training pairs: 12
- Learned synaptic weight: 1.3083
- Target response before training: false
- Target response after training: true
- Restored synaptic weight: 1.3083
- Target response after reload: true
- Automated tests: 8 passed, 0 failed

See [RESULTS.md](RESULTS.md) for run identity and interpretation.

## Run locally

Requires Node.js 22.13+.

```bash
npm test
npm run demo
```

## Next after acceptance

Do not jump directly to 1,000 neurons. First run parameter sweeps for learning rate, trace decay, interval, threshold, adaptation and initial weight. Compare against (a) fixed weight/no learning, (b) shuffled timing, and (c) anti-causal timing. Then test a small multi-neuron network on held-out pattern associations.

## Evidence policy

A design document is not implementation evidence. A passing unit test is not proof of general intelligence. The current result demonstrates a controlled, supervised temporal association in a two-neuron network only. It does not demonstrate autonomous concept discovery, semantic understanding, or generalisation.
