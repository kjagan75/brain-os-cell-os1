# EHN-1 Four-Way Ablation — Results

<badge>Completed</badge>

## Validated run
- Code commit: c5272d18ad2e87850a1207ccdccc64f8bc0cb3b2
- GitHub Actions run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48857022569 — success
- Node.js 24.22.3; EHN-1 tests 8/8; chess tests 6/6; original chess demo passed; ablation tests passed.

## Protocol
- 12 independent seeds × 160 learning episodes per variant.
- Four training positions and four held-out positions.
- Same chess.js legal move environment, feature vocabulary, reward function and seeded random streams.
- Reward: one-ply material change minus half the strongest immediate opponent capture. This is a deliberately small proxy, not chess-engine evaluation.

## Aggregate held-out result
| Variant | Method | Mean reward | Optimal-action rate |
|---|---|---:|---:|
| A | Static linear control | 9.000 | 100% |
| B | Hybrid dynamics + global reward association | 9.000 | 100% |
| C | Hybrid dynamics + local reward-plastic synapses | 9.000 | 100% |
| D | Association-only learner | 9.000 | 100% |

## Interpretation
**This run provides no evidence that the hybrid neuron improves performance.** All four variants reached the maximum measured result on the four held-out positions. The benchmark has a ceiling effect: the selected positions and one-ply reward proxy are too easy to distinguish the architectures. A static capture heuristic already solves this test.

This is a useful negative result about the experiment design, not proof that the neuron is useless. We must not claim B/C outperform A/D. Per-seed values exist in the benchmark result object, but the CI demo currently prints aggregates only; seed-level variance is not yet included in this recorded report.

## Required next experiment
Build a harder held-out suite with safe captures, poisoned/defended captures and non-capture alternatives; include explicit exposure/risk features and reward reversal. Ensure the static heuristic does not already solve every test. Keep identical inputs/rewards across variants, print per-seed scores and variance, and retain the same CPU-only setup.

## Scientific boundary
The result tests only this feature vocabulary, local plasticity rule, temporal gate and one-ply proxy. It does not establish autonomous representation discovery, general intelligence, biological equivalence, or strategic chess competence.