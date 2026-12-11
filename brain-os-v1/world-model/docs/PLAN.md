# BRAIN-OS World-Model Test Plan

## Current status
- [x] Define hidden nonlinear dynamical environment and separate seeded splits.
- [x] Implement persistence, online linear and polynomial baselines.
- [x] Connect EHN-1 HybridNeuron dynamics and local PlasticSynapse learning to the prediction path.
- [x] Add a matched stateless EHN association ablation with identical topology and train examples.
- [x] Add learning and architecture tests.
- [x] Add 20-seed end-to-end benchmark with per-seed metrics, confidence intervals and resource measurements.
- [ ] Execute full CI benchmark and inspect all per-seed results.
- [ ] Interpret results against predeclared criteria; do not claim a neuron advantage unless dynamic EHN beats its stateless ablation.

## Experimental design
Each observation is only (x, action u, next state y); the regime and generating equation remain hidden from learners. A 7x7 joint state/action tile population connects to 41 output-value neurons through bounded local plastic synapses. The supervised next-state target activates one output neuron. The EHN variant uses HybridNeuron membrane integration, threshold, adaptation and refractory dynamics for encoding and output; synaptic weights are changed through EHN-1's local pre/post trace rule. The stateless ablation uses the same tile features, synapse count, weight bounds and local association updates, but decodes the synaptic scores directly without neuron state.

Evaluation uses 20 independently seeded worlds; held-out states/actions, forced action interventions, a hidden regime switch, adaptation on the first half of the switched regime, and retention on the original held-out set. Per-seed MAE/RMSE, mean, standard deviation, 95% confidence intervals, runtime and heap delta are reported. This is a compact associative predictor, not evidence of AGI or autonomous discovery of arbitrary representations.

## Working rule
Build one complete end-to-end vertical slice. Keep the environment CPU-only, deterministic and inspectable. Keep historical EHN-1 and chess experiments unchanged. No LLM is used in the learning or prediction loop.
