# EHN-1 Four-Way Ablation Plan

Status: implementation added; empirical result pending automated execution.

## Question
Do temporal neuron dynamics or local synaptic plasticity add value beyond static scoring and ordinary reward-updated feature associations?

## Variants
- A — Static linear control: fixed material-capture prior; no neuron dynamics or learning.
- B — Hybrid dynamics: persistent EHN-1 neurons with leak, threshold, adaptation and refractory behaviour; reward-updated associations.
- C — Local plasticity: feature-to-action weights updated locally from active-feature eligibility and reward; no separate global association table.
- D — Association-only: reward-updated feature weights without neuron state.

## Protocol
- Same chess.js legal-move environment, feature vocabulary, reward function, training positions, episode count, exploration and seeded random streams.
- 12 independent seeds, 160 episodes per seed.
- Four held-out positions are never used for training.
- Report mean held-out reward and optimal-action rate, including per-seed values.

## Reward and limits
Reward is a one-ply proxy: material change after a candidate move minus half the strongest immediate capture available to the opponent. This is not a chess engine or authoritative tactical label; it can miss pins, forks, discovered attacks and multi-ply tactics.

## Interpretation
- B vs D estimates the incremental contribution of temporal neuron activation under reward-updated associations.
- C vs D compares a local plasticity rule, not a pure neuron-dynamics ablation.
- A is a static non-learning floor, not a capacity-matched learning baseline.
- No outcome is presumed. If B/C do not consistently beat D on held-out positions, do not claim neuron value.