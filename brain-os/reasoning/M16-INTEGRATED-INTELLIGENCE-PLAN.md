# M16 — Integrated Intelligence Prototype

**Status:** Prototype implementation; experimental, not an AGI claim.

## Purpose
Compose existing BRAIN-OS learning, memory, prediction, planning and evaluation into one end-to-end experiment before adding more subsystems.

## Research and existing work reused
- M8 GeneralIntelligenceRuntime: structured task boundary and shared cognitive runtime.
- M9 RepresentationDiscovery: cautious feature/action-effect discovery and ambiguity quarantine.
- M10 SemanticIntelligence: evidence-backed concept/goal proposals; proposals are not verified truth.
- M11 ClosedLoopGoalLearning: paired candidate/baseline validation and human-review gate.
- M12 AutonomousExperimentalLearning: persisted paired experiments and disjoint train/validation partitions.
- M13 KeyLockEnvironment: observation-driven transition learning, bounded mechanism probes and frozen held-out validation.
- M14 goal-directed exploration and M15 risk-aware multi-step planning: supported-transition-only planning and replanning.
- RE v1: explicit bounded symbolic inference with proof traces, conflict reporting and unknown handling.
- SQLite: one persistent knowledge/experience authority.

Research principles: model-based reinforcement learning, active learning/information gain, continual learning with provenance, symbolic/neural-symbolic composition, held-out generalisation, paired evaluation, and causal caution (correlation is not causal proof).

## Integrated loop
Observe → represent → retrieve/remember → predict → reason → plan → guarded act → evaluate → update.

The first executable slice composes M13–M15's learned Key-Lock transition model and held-out planner comparison with RE v1. The learned two-cell conveyor transition becomes a provenance-bearing observation fact. A symbolic rule derives a local planning consequence with a replayable proof trace.

## M16.1 — Integrated prototype
- Run paired M13-control/M15-treatment experiments on identical seeds and separate SQLite databases.
- Keep training and held-out validation seeds disjoint; freeze transition learning during validation.
- Surface the learned mechanism prediction and its source experiment.
- Convert only the learned transition observation into an explicit fact; compare it to the declared one-cell movement prior.
- Use RE v1 to infer that a changed transition requires replanning, retaining premise and rule IDs.
- Emit a JSON report with seed partitions, model-freeze check, held-out metrics, learned transition evidence, inference result and limitations.

## Acceptance gates
- Existing M15 paired experiment and safety/evidence gates remain authoritative.
- Training and validation seeds are disjoint and identical across policy arms.
- Model is frozen during validation.
- RE conclusion has a proof trace back to the learned transition fact and rule.
- No unsupported or provisional fact is promoted to validated truth.
- Unit tests pass and CI executes the integrated demo.
- Report distinguishes execution, held-out evidence and inference; no green CI or aggregate score is called AGI.

## Known limitations and next research
The first prototype still uses a small structured simulator, a supplied task goal, hand-defined action vocabulary and a known one-cell prior. M13's conveyor adaptation is targeted and bounded, not spontaneous discovery of arbitrary mechanisms. RE rules are explicit. This does not demonstrate open-domain concept formation, autonomous goal invention, robust causal discovery, natural-language understanding, robotics or broad transfer.

Choose subsequent work from measured failures: richer object/relational world models, intervention-based causal learning, learned representation beyond scalar effect signatures, transfer across genuinely different task families, and controlled continual-learning interference tests. Do not add complexity without a falsifiable experiment.
