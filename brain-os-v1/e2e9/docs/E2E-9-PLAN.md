# BRAIN-OS E2E-9 — Autonomous Relationship Discovery

## Objective
Test whether the learner can discover a directed relationship graph from interventions without receiving the graph, edge list, or coefficients; then detect and localise one hidden edge-strength change.

## Hidden environment
Four observed variables A, B, C, D with a sparse linear acyclic mechanism:
- A -> B
- A -> C
- B -> D
- C -> D
The evaluator alone knows the graph and coefficients. The learner receives variable labels and an intervention interface, not the graph or coefficient values.

## Discovery protocol
- There are 12 possible directed pairs among four variables.
- The learner maintains an untested-pair queue and selects the next pair by highest uncertainty; deterministic seeded tie-breaking chooses among equally uncertain pairs.
- For each selected source-target pair, it runs paired interventions at source=-1 and source=+1, clamping every other non-target variable to zero.
- The target response difference estimates the direct causal coefficient, isolating direct edges from indirect paths.
- A fixed noise-aware threshold classifies an edge as present or absent.
- All 12 pairs are tested; the resulting directed graph is compared with evaluator-only ground truth.

## Change localisation
- After initial discovery, the evaluator changes only B -> D.
- The learner re-probes the 12 candidate pairs using the same controlled intervention interface.
- It compares new estimates with its stored graph, localises the changed relationship, updates that edge, and retains all other edge estimates.
- Evaluation uses held-out interventions not used for fitting.

## Predeclared gates
1. Initial directed-edge precision >= 0.95 and recall >= 0.95.
2. Initial coefficient MAE on true edges < 0.03.
3. Correctly localise the changed edge in at least 18/20 seeded trials.
4. Post-change coefficient MAE on true edges < 0.03.
5. Unchanged edge estimates have zero stored-state drift during selective update (<= 1e-12).
6. Five automated tests pass and complete per-trial evidence is retained.

## Controls and scope
- 20 deterministic seeds.
- Candidate variable names and ability to intervene on one variable are provided; graph structure and coefficients are hidden.
- The direct-effect intervention clamps all other non-target variables, so each measured response is attributable to the tested direct pair in this specified structural model.
- The learner tests all 12 directed pairs; this is systematic active intervention scheduling, not a claim of optimal experiment design.
- Synthetic, fully observed, four-variable, linear, acyclic environment. No hidden confounders or nonlinear mechanisms.

## Limitations
This is bounded causal-structure discovery over a supplied variable set and intervention interface. It does not establish open-world variable discovery, arbitrary graph induction, latent-variable causal inference, nonlinear causal discovery, broad transfer, real-world robustness, or AGI.
