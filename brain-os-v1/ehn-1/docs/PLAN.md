# EHN-1 Delivery Plan and Evidence Tracker

Status: implementation in progress  
Priority: learn from experience  
Execution: CPU-first, local, no external npm dependencies

## Scope

Build and validate one complete vertical slice: neuron dynamics → spike transmission → experience-dependent synaptic change → learned association probe → SQLite save/reload → repeat probe.

Keep this work isolated under `brain-os-v1/ehn-1/`. Do not modify or replace the earlier V1 prototype, CELL-OS work, V0.3.16, existing branches, or main.

## Increments

| ID | Deliverable | Status | Evidence |
|---|---|---|---|
| EHN-1.0 | Mathematical specification and stability safeguards | Complete | SPEC.md |
| EHN-1.1 | Hybrid neuron and bounded STDP network | In progress | Source and unit tests |
| EHN-1.2 | Causal versus anti-causal learning sample | Pending | Demo output and tests |
| EHN-1.3 | SQLite snapshot and experience persistence | Pending | Restart test |
| EHN-1.4 | End-to-end CI and reproducible sample | Pending | GitHub Actions run |
| EHN-1.5 | Parameter sensitivity and baseline comparison | Future | Separate experiment report |
| EHN-1.6 | Multi-neuron representation experiment | Future | Held-out evidence required |

## Prototype acceptance

- [ ] Neuron threshold, leak, reset, adaptation and refractory behaviour verified.
- [ ] Causal pre-before-post pairing strengthens the synapse.
- [ ] Anti-causal post-before-pre pairing weakens the synapse.
- [ ] Source-only probe fails before training.
- [ ] Source-only probe succeeds after training.
- [ ] All weights and neuron states remain finite and bounded.
- [ ] SQLite snapshot reload preserves learned weight and behaviour.
- [ ] Automated tests pass on Node.js 22.13+.
- [ ] Demo output and CI evidence retained.

## Run locally

From this directory:

```bash
npm test
npm run demo
```

## Next after acceptance

Do not jump directly to 1,000 neurons. First run parameter sweeps for learning rate, trace decay, interval, threshold, adaptation and initial weight. Compare against (a) fixed weight/no learning, (b) shuffled timing, and (c) anti-causal timing. Then test a small multi-neuron network on held-out pattern associations.

## Evidence policy

A design document is not implementation evidence. A passing unit test is not proof of general intelligence. Mark a gate complete only when its executable test or experiment output is available.