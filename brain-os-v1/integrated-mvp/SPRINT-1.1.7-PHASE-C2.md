# Sprint 1.1.7 Phase C.2 — Independent rule discovery and transfer

## Research question
Can the learner infer reusable action-effect schemas from interaction, without being supplied the task-family label, causal relation, constraint, phase, or rule identifier, and reuse those schemas on unseen layouts?

## Information boundary
The environment observation contains only the agent, goal, typed objects, object attributes and positions. It does not expose family labels, relation edges, constraints, phase names, rule IDs, or a rule-specific action plan. The simulator retains private ground-truth semantics solely to produce feedback.

## Discovery method
The learner enumerates generic interventions against observed entities. It compares before/after observations and records changed properties. Goal-enabling schemas are promoted only after the resulting state is empirically verified to enable goal completion. Non-goal-enabling causal effects are retained as observations too; this is needed to discover that leaving a pressure plate closes the door. Schemas are keyed by observed object type and action, not layout ID or hidden family label.

## Transfer protocol
- Discover one goal-enabling schema per family on layouts 0–3.
- Discover the pressure-plate release effect separately from an initially occupied plate; verify that leaving closes the door, even though that action does not itself enable goal completion.
- Freeze the model before held-out evaluation.
- Evaluate 20 unseen offset layouts per family (IDs 100–119).
- Require two actions per successful transfer: the learned intervention and move-to-goal.
- Verify the frozen model snapshot is unchanged throughout held-out evaluation.
- Retain per-task outcomes and the learned schema/effect evidence.

## Scientific boundaries
This first experiment tests intervention-based rule discovery and transfer across offset layouts within each known object vocabulary. It does not test transfer to unseen rule families, radically different topology, natural language, robotics or general AGI. The initial cold-start reference has no schemas and is not an equal-interaction adaptive-policy comparison. A subsequent benchmark must compare frozen, adaptive and cold-start agents under paired, equal interaction budgets and report confidence intervals.

## Acceptance criteria
- Hidden labels and explicit relations/constraints are absent from learner observations.
- Four goal-enabling action schemas are discovered from observed interventions and goal feedback.
- The pressure-plate inverse effect (leave → plate unoccupied and door closed) is independently observed and retained as a causal effect.
- Each schema transfers to 20 held-out layouts.
- Frozen evaluation performs no model writes.
- Persistence/restoration preserves discovered schemas.
- All existing integrated tests remain green.
