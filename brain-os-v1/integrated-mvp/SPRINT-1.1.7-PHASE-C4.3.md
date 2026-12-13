# Sprint 1.1.7 Phase C.4.3 — Causal Dependency Discovery

## Scope

Build an independently testable learner over visible intervention records. The learner receives neither the environment task object nor latent program, target IDs, prerequisite lists, rule facts or evaluator output.

## Implemented

- Evidence records now retain the pre-intervention visible context, target state and episode identity. Snapshot restore remains backward-compatible with evidence schema v1; new snapshots use evidence schema v2.
- CausalDependencyLearner extracts observed state transitions, including reverse transitions.
- Prerequisite candidates are inferred from matched context contrasts: action, target type/state and all non-candidate context features are held fixed while candidate state feature values vary.
- Conjunctive conditions are tested using complete factorial cells, with an effect required in exactly one condition combination.
- A dependency is rejected when matched strata disagree, factorial cells are missing, outcomes are inconsistent, or support does not meet the minimum number of distinct episodes.
- When evidence shows another action producing the enabling state feature, the model links that action as an enabling action.
- Learner supports freeze, snapshot and restore.

## Contract tests

Run: npm run test:phase-c4-3 --prefix brain-os-v1/integrated-mvp

Tests cover:
1. A key activation prerequisite for switch activation, including the enabling action.
2. A two-condition AND dependency.
3. Reversible effects in both directions.
4. Rejection of perfectly correlated features without independent matched contrasts.
5. Freeze/snapshot/restore behavior.
6. Evidence context and episode identity capture.

## Scientific boundaries

This is a symbolic evidence learner over supplied object categories and visible state properties. It does not discover raw sensory features, guarantee causal identification under arbitrary hidden confounding, or yet compose a multi-step plan. The matched-contrast and factorial coverage requirements intentionally prefer abstention over unsupported causal claims. A planner and held-out compositional benchmark remain future work.
