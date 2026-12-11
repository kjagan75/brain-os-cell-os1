# EHN-1 Prototype Results

Date: 2026-12-11  
Implementation branch: `ehn-1-hybrid-neuron-prototype`  
Pull request: [#114](https://github.com/kjagan75/brain-os-cell-os1/pull/114)  
Validation run: [GitHub Actions run 48852416403](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48852416403)  
Validated commit: `c619e9fd242cc8e78db51e990e776949cf43128e`  
Runtime: Node.js 24.22.3 on Ubuntu 26.04

## Automated tests

| Test | Result |
|---|---|
| Membrane integration, leak, threshold and reset | Pass |
| Adaptation and refractory behaviour | Pass |
| Causal STDP potentiation | Pass |
| Anti-causal STDP depression | Pass |
| Bounded finite state under repeated stimulation | Pass |
| Learned association and frozen evaluation probe | Pass |
| SQLite snapshot restore and recall | Pass |
| Invalid input and duplicate connection rejection | Pass |

**Total: 8 passed, 0 failed.**

## End-to-end sample

The demo used two neurons (source and target) and one directed synapse. Before training, a source-only pulse did not activate target. Twelve causal source-then-target training pairs were then supplied. The target's training spike was externally prompted; this is supervised temporal pairing, not autonomous discovery.

| Measurement | Observed result |
|---|---:|
| Initial synaptic weight | 0.1000 |
| Number of causal training pairs | 12 |
| Learned synaptic weight | 1.3083 |
| Target fired on source-only probe before training | No |
| Target fired on source-only probe after training | Yes |
| Restored synaptic weight after SQLite reload | 1.3083 |
| Target fired on source-only probe after reload | Yes |

Evaluation probes used `learn: false`, so they did not update synaptic weights or eligibility traces. The identical pre/post-reload weight and repeated target response verify persistence for this small experiment.

## Interpretation

The prototype demonstrates:
- hybrid continuous-state/discrete-spike neuron execution;
- adaptation and refractory behaviour;
- bounded, timing-dependent synaptic modification;
- expression of a trained association without the teaching pulse;
- SQLite snapshot restoration and repeatable recall.

It does **not** demonstrate autonomous concept formation, unsupervised semantic learning, generalisation, predictive coding, reasoning, or AGI. Parameter sensitivity, shuffled-timing controls, larger networks, held-out tasks, and resource profiling remain future work.

## Reproduction

From `brain-os-v1/ehn-1/`:

```bash
npm test
npm run demo
```
