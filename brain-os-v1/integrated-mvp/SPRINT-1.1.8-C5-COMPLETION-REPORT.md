# Sprint 1.1.8 — C.5 Completion Report

**Implementation PR:** [#149](https://github.com/kjagan75/brain-os-cell-os1/pull/149)  
**Benchmark and audit CI run:** [#49171739208](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49171739208)  
**Evidence artifact:** `brain-os-phase-c5-evidence` (90-day retention)

## Executive result

C.5 delivered an end-to-end symbolic sensor-learning path: unlabelled numeric observations → experience-derived representation clusters → action-effect and prerequisite discovery → compositional planning → held-out transfer. All four focused contract-test suites, the benchmark and the independent audit passed in the integrated MVP CI job.

This is a finite synthetic-sensor experiment. It is not raw image perception, open-world intelligence or AGI.

## Delivered phases

### C.5.1 — Unlabelled sensor environment
- Anonymous entity references, 8-channel numeric sensor vectors, 3-channel state vectors and anonymous action tokens.
- Four generated topology families, per-channel nuisance transformations, sensor noise and same-family distractors.
- Hidden latent archetypes, targets, action effects and prerequisite facts held in a private evaluator registry.
- Reversible visible state changes supported for causal effect evidence.
- Five contract tests passed.

### C.5.2 — Experience-derived representation
- Per-vector centering/scaling followed by incremental online clustering.
- The model learned three stable clusters from anonymous experience, without semantic labels or pretrained embeddings.
- Training used four seeds; evaluator-only cluster alignment was fixed using training seeds before held-out scoring.
- Held-out assignment: 60/60 objects correct across five unseen nuisance-transformed seeds.
- Snapshot/restore, model hash identity, duplicate suppression, freeze and safe abstention tested.
- Five contract tests passed.

### C.5.3 — Affordance and causal discovery
- A representation adapter converted only visible sensor observations and before/after intervention outcomes into causal evidence.
- Discovered anonymous action-effect schemas, reversible state transitions and prerequisite conditions.
- Actual generated-environment interventions demonstrated the chain represented by the anonymous tokens `u0 → u1 → u2`; no semantic action names or latent program facts were passed to the learner.
- Evidence provenance, freeze and restore tested.
- Four contract tests passed.

### C.5.4 — Compositional planning
- A planner derives action order from learned enabling-action evidence using a dependency graph and topological ordering.
- It selects candidate entities through the frozen representation and verifies each action through the environment's visible feedback.
- It abstains on causal cycles and invalid budgets.
- Twelve held-out seeds solved end to end in the focused planner suite.
- Three contract tests passed.

### C.5.5 — Held-out benchmark

- Representation training seeds: 501–504.
- Causal training: three episodes on fixed seed 520.
- Held-out: 80 disjoint seeds (6000–6079), balanced across four topology generators.
- Both policies had a maximum budget of 12 candidate/action interventions per task and used the same held-out seeds.
- Cold-start baseline: random permutation of anonymous entity/action pairs, capped at 12 attempts.

| Policy | Success | Mean actions |
|---|---:|---:|
| Learned representation + causal planner | 80/80 (100%) | 7.525 |
| Random cold-start ordering | 0/80 (0%) | 12.000 |

Paired success advantage: **+100 percentage points**, bootstrap 95% CI **[100, 100] pp**.  
Paired action difference: **−4.475 actions**, bootstrap 95% CI **[−4.95, −4.00]**.

The confidence interval is degenerate for success because all 80 paired outcomes were identical (learned success, random failure); it should not be read as broad evidence beyond this benchmark distribution.

### C.5.6 — Methodology audit
All 14 audit checks passed:
- Disjoint training and held-out seed partitions.
- 80 unique held-out seeds and coverage of all four topologies.
- Same-seed paired evaluation and equal maximum budgets.
- Recomputed success counts and paired success difference.
- No semantic object/action labels supplied to learner APIs.
- Explicit synthetic-sensor boundary.
- Frozen representation and causal model hashes unchanged through evaluation.
- Resource fields present.

## Resource observations

Measured on the GitHub Actions runner for training plus held-out evaluation:
- Elapsed time: approximately 695 ms.
- Model JSON: 2,739 bytes.
- Causal evidence JSON: 206,455 bytes across 168 intervention records.
- Heap snapshot: approximately 5.5 MB before and 12.5 MB after.
- RSS snapshot: approximately 52.1 MB before and 96.8 MB after.

These are CI-host process snapshots, not peak-memory guarantees or measurements on a home machine.

## Scientific boundaries and remaining gaps

1. Sensor inputs are synthetic low-dimensional numeric vectors with three fixed latent archetypes; this is not raw camera, audio or tactile perception.
2. Representation learning is a compact invariant clustering method, not a deep neural encoder. The distance threshold is fixed in advance for this benchmark.
3. The action vocabulary is a small anonymous token set, and the task program family is finite.
4. The random baseline is a non-adaptive random ordering baseline, not a strong active-exploration algorithm.
5. The benchmark demonstrates transfer across generated seeds, nuisance transformations and four topology families, not arbitrary real-world environments.
6. CI-run resource measurements require separate local-device profiling before claiming low-end home-machine suitability.

## Merge and release status

PR #149 remains draft and unmerged. C.4 PRs #146, #147 and #148 remain unmerged. No merge was performed. Final completion status remains subject to the exact-head full BRAIN-OS CI workflow finishing successfully.
