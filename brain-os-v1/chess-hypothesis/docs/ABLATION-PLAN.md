# EHN-1 Four-Way Ablation Plan

Status: implementation added; empirical result pending automated execution.

## Question
Do temporal neuron dynamics and local synaptic plasticity add value beyond static scoring and ordinary reward-updated feature associations?

## Variants
- A — Static linear control: fixed material-capture prior; no neuron dynamics or learning.
- B — Hybrid dynamics + global association: EHN-1 leak, threshold, adaptation and refractory dynamics gate each feature; reward updates a shared feature-association table.
- C — Hybrid dynamics + local plasticity: the same EHN-1 feature gate is used, but reward updates feature-to-action synapse weights locally; no separate global association table.
- D — Association-only: the same reward-updated feature table as B, without the EHN-1 temporal gate.

## Protocol
- Same chess.js legal-move environment, feature vocabulary, reward function, training positions, episode count, exploration and seeded random streams.
- 12 independent seeds, 160 episodes per seed.
- Four held-out positions are never used for training.
- Report mean held-out reward and optimal-action rate, including per-seed values.
- Feature candidates are precomputed once per position so all variants receive identical rewards and benchmark runtime stays small.

## Reward and limits
Reward is a one-ply proxy: material change after a candidate move minus half the strongest immediate capture available to the opponent. This is not a chess engine or authoritative tactical label; it can miss pins, forks, discovered attacks and multi-ply tactics. The temporal gate uses a three-step pulse response whose input current is feature-type encoded; this is a deliberately small nonlinear activation test, not a learned sensory encoder.

## Interpretation
- B vs D estimates the incremental contribution of the specified EHN-1 temporal gate under otherwise shared reward-updated associations.
- C vs B compares local reward-plastic synapse updates with global feature association updates while retaining the same neuron gate.
- A is a static non-learning floor, not a capacity-matched learning baseline.
- No outcome is presumed. If B/C do not consistently beat D on held-out positions, do not claim neuron value.