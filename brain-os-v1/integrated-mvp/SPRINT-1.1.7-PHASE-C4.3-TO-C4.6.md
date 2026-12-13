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

## Acceptance and interpretation

C.4 is complete only if the generated-environment causal-discovery tests, three-step planner integration tests, held-out benchmark, restart verification, methodology audit, and all required CI jobs pass.

Any failure must be retained and reported; thresholds must not be relaxed after seeing the held-out results. Metrics apply only to this finite symbolic task family and its supplied object vocabulary.
