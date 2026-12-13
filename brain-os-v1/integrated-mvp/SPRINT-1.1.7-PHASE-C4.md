# Sprint 1.1.7 Phase C.4 — Compositional Causal Generalisation

Status: specification and experiment protocol; implementation and results pending.
Parent: Phase C.3 robust generalisation.
Branch: `agi/sprint-1-1-7-phase-c4-compositional-causal-generalisation`.

## 1. Research question

Can BRAIN-OS independently discover causal effects, infer multi-step dependencies, compose multiple learned rules into a goal-directed plan, and transfer that composition to held-out combinations and environments?

C.3 selected one causal object from same-category distractors. C.4 removes the single-causal-object assumption. A successful task may require two or more critical objects, several interacting rules, temporal conditions, and a choice among alternative valid routes.

The learner must not receive the hidden causal target set, rule labels, dependency graph, task recipe, or a precomputed plan.

## 2. Environment contract

Each task is generated from a latent causal program. The generator retains ground truth for scoring; the learner receives only observable state and generic action affordances.

### Required task mechanics

1. **Key + switch composition:** a key unlocks a mechanism; a switch then powers/opens the door. Either intervention alone is insufficient.
2. **Pressure plate + second action:** a plate must remain occupied while another mechanism is activated. Leaving the plate reverses its effect.
3. **Blocker + alternate route:** pushing a blocker changes reachability; the learner must discover whether to clear a direct route or use a longer valid route.
4. **Two-route composition:** at least two distinct successful action sequences exist, with different causal prerequisites or costs.
5. **Decoy combinations:** individually plausible objects and interventions produce partial effects but do not complete the goal.
6. **Interacting gates:** a task may require sequential gates, shared prerequisites, or a condition that must remain true during a later action.

Object categories may be present in the first C.4 slice as observable affordance labels, but category discovery from raw pixels/sensors is explicitly out of scope. The environment must not expose which object instance is causal.

### Graph and layout variation

Use at least four topology generators, including:
- branched graph with two independent goal routes;
- cyclic graph with a shared prerequisite;
- multi-room graph with sequential gates;
- graph with a temporary/conditional connection.

Randomise entity IDs, object order, edge order, object positions, door ordering, route lengths and decoy placement. Include distractors of the same type as critical objects. Some decoys must lie on plausible paths or articulation-like positions so C.3's single-node selector cannot solve the task.

## 3. Learner responsibilities

The learner must build its own causal model from interventions and outcome feedback.

- Enumerate generic actions against observable entities; do not query hidden target IDs.
- Record pre/post state differences, action context, persistence and reversibility.
- Distinguish local effects from goal-enabling effects.
- Infer prerequisite relations from interventions and failed/successful action orderings.
- Represent conjunctive conditions (A AND B), ordering (A BEFORE B), and persistence/temporal constraints (A must remain true while B occurs).
- Compose learned causal schemas into candidate plans.
- Validate plans against observed transitions; reject unsupported chains.
- Maintain alternative plans rather than hard-coding one route.
- Replan when an expected effect fails or a condition reverses.
- Freeze the model before frozen-transfer evaluation; record all adaptation separately in the adaptive policy.

A plan is valid only when each predicted transition is supported by learned evidence and the environment's actual goal feedback confirms completion.

## 4. Dataset and split

Initial target: 4 rule/mechanic families × 4 topology families, with multiple generated layouts per cell.

Use disjoint train, validation and untouched test seeds. The test split must include **unseen combinations of individually learned mechanics**, not merely new layouts of a familiar full recipe.

Recommended first evaluation:
- Training: learn primitive causal effects and prerequisites on isolated or partially composed tasks.
- Validation: tune representation/plan-search limits and failure handling.
- Test A: held-out layouts with familiar compositions.
- Test B: held-out compositions of known primitives (e.g. key + pressure plate when training saw key + switch and plate + blocker).
- Test C: held-out topology/composition pairs and distractor arrangements.

Publish the exact generator version, seed manifest, split signatures and overlap checks before evaluating.

## 5. Comparators and budgets

Evaluate on identical paired task seeds:
1. **Frozen compositional transfer:** train, persist and freeze the causal model; no learning writes during test.
2. **Adaptive causal learning:** begin with the same learned primitive model but permit evidence updates during test.
3. **Cold start:** no learned schemas; generic intervention and replanning only.
4. **Ablations:** remove dependency representation; remove conjunctive conditions; remove temporal/persistence tracking; disable alternative-route search.
5. **Oracle upper bound:** generator-ground-truth planner, clearly labelled as an upper bound and never presented as a learned system.

Set equal maximum environment-interaction budgets per task and report realised interactions separately. Count every intervention, movement, goal check and reset/fork according to a published accounting rule. Do not silently give one policy free counterfactual probes.

## 6. Required measurements

- Goal success rate and paired confidence intervals.
- Mean and median interactions to goal.
- Valid-plan rate, invalid-plan rate and unnecessary-action rate.
- Causal-effect precision/recall against hidden generator ground truth (evaluation only).
- Dependency-edge and conjunction accuracy.
- Alternative-route discovery: number of distinct valid plans found and route-cost regret.
- Reversal/persistence handling accuracy.
- Calibration of predicted transition outcomes, if probabilities are emitted.
- Performance by composition, topology, number of critical objects and distractor count.
- Failure taxonomy: wrong object, missing prerequisite, wrong order, lost temporary condition, invalid route, stale plan, budget exhaustion.
- Restart integrity: persisted model hash, restored model equivalence, and fresh-process evaluation.
- Frozen-model immutability and zero test-time writes.

Use paired bootstrap intervals over task seeds (at least 10,000 replicates for the final report), preserving task pairing. Retain raw per-task results and machine-readable aggregate summaries.

## 7. Acceptance gates

C.4 is not complete until all of the following hold:

1. Contract tests prove that single-object shortcuts cannot solve the composed tasks.
2. The learner discovers at least two independently necessary causal conditions and their correct ordering in every required mechanic family.
3. It represents and solves at least one conjunctive and one temporal/persistence dependency.
4. It discovers two distinct valid plans in tasks designed to have alternative routes.
5. Frozen transfer succeeds on untouched held-out compositions, with per-composition results and paired uncertainty.
6. The ablations show that the relevant dependency/temporal/route components matter; otherwise simplify the claims.
7. Model persistence and fresh-process restart reproduce the frozen evaluation.
8. No hidden target IDs, task labels, rule IDs, ground-truth dependency graphs or solution scripts enter the learner observation or policy.
9. Benchmark artifacts include source commit, protocol, seed manifest, per-task outcomes, failure reasons, hashes and statistical analysis.

Do not set arbitrary success thresholds after seeing results. Freeze thresholds and splits before the final test run. If a gate fails, report it and make the next increment a targeted fix rather than changing the test set.

## 8. Scientific boundaries

A successful C.4 result would demonstrate compositional causal learning and planning within the tested symbolic environment distribution. It would not establish open-world causal discovery, raw perception, natural-language understanding, robotics, broad transfer or AGI. Object vocabulary and action affordances remain supplied in this phase.

## 9. Implementation sequence

- C.4.1: latent-program task generator, hidden-state separation, deterministic replay and leakage tests.
- C.4.2: intervention evidence store and causal effect/reversal learning.
- C.4.3: dependency and conjunction learner; prerequisite and temporal-condition tests.
- C.4.4: compositional planner with alternative-route search and replanning.
- C.4.5: held-out composition benchmark, paired comparators, ablations and restart artifact.
- C.4.6: independent methodology audit; freeze protocol and run untouched final test.

No result is claimed by this specification.