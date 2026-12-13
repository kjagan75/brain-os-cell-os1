# Sprint 1.1.7 — Phase C.4.3 to C.4.6

## Objective

Demonstrate that BRAIN-OS can discover causal dependencies from interventions in its hidden-program compositional environment, use those dependencies to plan multi-step actions, transfer the frozen model to held-out layouts/topologies, and preserve reproducible evidence.

This is a finite symbolic benchmark. It is not evidence of open-world causal discovery, raw sensory perception, natural-language understanding, robotics, or AGI.

## C.4.3 — Environment-grounded causal discovery

- Extend intervention evidence with the visible target node and context object locations.
- Use matched pre/post interventions on the same candidate target, without exposing latent rule IDs, target IDs, fact names, or prerequisite lists to the learner.
- Require multiple distinct episode IDs per factorial evidence cell.
- Discover action prerequisites from actual generated-environment interactions; retain reversible effects and the existing synthetic conjunction/confounding contract tests.
- The generated task program is accessible only to the evaluator through the private task registry.

## C.4.4 — Compositional planning

- Convert discovered enabling-action links into a directed action-dependency graph.
- Topologically order actions; abstain on cycles, unsupported action sets, missing routes, or exceeded action budgets.
- Enumerate simple start-to-goal graph routes and return shortest alternatives.
- Execute candidate-target probing in the learned dependency order; only observed state changes advance to the next action family.

## C.4.5 — Held-out evaluation

- Train on repeated episodes from one fixed training layout, then freeze the learner.
- Evaluate 80 disjoint held-out seeds over all four topology generators.
- Compose a three-rule chain: key → switch → lever.
- Compare the learned planner with (a) random candidate/action ordering and (b) a shortest-path-distance-ordered intervention baseline.
- All policies receive the same maximum of 12 candidate actions per task; report realised action counts separately.
- Report paired bootstrap 95% confidence intervals over identical held-out seeds.
- Restore the frozen model in a separate Node.js process and compare SHA-256 model hashes before/after restart and evaluation.

The shortest-path comparator is explicitly a topology-distance-ordered intervention baseline: the environment does not currently require physical movement actions, so this is not represented as a fully embodied navigation agent.

## C.4.6 — Methodology audit

The audit checks:
- Disjoint training and held-out seeds.
- No hidden program hash passed to the learner.
- Paired evaluation on identical seeds.
- A common maximum action budget and per-policy compliance.
- No model writes during frozen evaluation.
- Separate-process persistence hash equality.
- Valid paired bootstrap interval structure.

Machine-readable benchmark and audit JSON files are retained by CI for 90 days.

## Measured result on exact benchmark run

Run #49169586957 (head `c7bf7f97af271e8ab4a5018c04bd3971f3d239d4`) completed the C.4.3 integration, C.4.4 planner, C.4.5 benchmark and C.4.6 audit steps successfully.

- Training: 16 repeated episodes on one fixed layout; 304 intervention records.
- Discovered dependencies: `key|interact → switch|activate → lever|pull`.
- Held-out evaluation: 80 disjoint seeds across all four topology generators.
- Learned planner: 80/80 successes (100%); mean 7.1125 actions.
- Random ordering: 15/80 (18.75%); mean 11.5625 actions.
- Shortest-path-distance-ordered intervention baseline: 15/80 (18.75%); mean 11.5875 actions.
- Paired success advantage: +0.8125 over each baseline; bootstrap 95% CI [0.725, 0.900].
- Paired action difference: −4.45 vs random (95% CI [−5.00, −3.8875]); −4.475 vs shortest-path ordering (95% CI [−5.00, −3.9375]).
- Every held-out task had multiple enumerated routes; mean enumerated routes 2.75.
- Frozen model SHA-256 remained `fa3a25143c4558dd869c834f0ef6759141e53a6b7d6c880f598baa39808cc6b4` across a separate-process restore and held-out evaluation.
- Independent audit passed seed separation, paired evaluation, budget, hidden-program separation, frozen-model immutability and restart checks.

### Interpretation boundary

The learner saw supplied symbolic object categories, visible states, entity references and node locations. It was trained on repeated episodes from one layout, then transferred to unseen seeds and four generated topology families. This is a finite symbolic compositional transfer result, not open-world causal discovery.

The shortest-path comparator is graph-distance-ordered intervention selection. Because the environment has no physical movement actions, it is not a full navigation baseline. Route enumeration is verified independently; route choice does not currently constrain the environment's action execution.

## Acceptance and interpretation

C.4 is complete only if the generated-environment causal-discovery tests, three-step planner integration tests, held-out benchmark, restart verification, methodology audit, and all required CI jobs pass.

Any failure must be retained and reported; thresholds must not be relaxed after seeing the held-out results. Metrics apply only to this finite symbolic task family and its supplied object vocabulary.
