# BRAIN-OS integrated Key-Lock MVP

A single Node.js application for the first integrated cognitive-loop objective. It uses a visible observation contract, an action-conditioned online transition model, bounded model-based planning, feedback-driven updates and embedded SQLite persistence.

## Requirements

- Node.js >= 22.13 (uses the built-in `node:sqlite` module)
- No external runtime dependencies

## Run

```bash
npm test
npm run demo
```

Set `BRAIN_OS_KEYLOCK_DB` to choose a persistent database path. The demo trains on generated source layouts with varied key and door positions, closes the process-owned store, reopens SQLite, evaluates on disjoint fully observed layouts, and measures frozen-model prediction calibration/support on a separate untouched seed set. It then evaluates a radius-1 partial-observation mode on another disjoint seed range: the agent accumulates visible map tiles and attempted-cell feedback in per-episode SQLite map memory, explores reachable unknown frontiers, and replans using its shared learned transition model. It compares against paired no-learning, random and reactive Manhattan-goal baselines, plus a full-information BFS shortest-path oracle. The BFS oracle sees the complete grid and is given the key-before-door rule, so it is an optimal-path reference rather than an equal-information learning competitor. The report calculates paired action regret only where both learned and oracle planners succeed, with a deterministic bootstrap 95% percentile interval. For partial observation it also compares the learned agent with a conventional incremental-map + one-cell BFS baseline on the same held-out seeds. Both receive the same radius-1 observations, attempted-cell feedback and goal coordinates. The conventional baseline has an explicit prior that ordinary movement is one cell and uses symbolic key/door rules; it does not use a learned transition model. This prior is disclosed so results are interpreted as an algorithm comparison, not a pure no-prior contest.

## Scope and limitations

The environment is a small synthetic 7x7 Key-Lock world. Its grid is explicitly observable; the agent is not given hidden simulator fields, the route, or a precomputed solution. The transition model learns local action outcomes from interaction and reuses them on held-out layouts. The current representation is hand-specified (tile class, key state, action); autonomous representation discovery, partial observability, broad transfer beyond the tested conveyor mechanism is not demonstrated. The demo reports support coverage separately from accuracy/calibration on supported predictions, disjoint seed partitions and the exact source commit, plus CI-machine wall time, CPU time, peak RSS, database size and interaction count. These resource figures are not a substitute for profiling the intended home machine. The Manhattan baseline is a reactive control baseline, not a strong model-based planner. The M2.3 experiment adds a changed conveyor mechanism: entering a marked tile can produce a two-cell displacement. The same transition model is extended to learn observed displacement (rather than only moved/not-moved), persist it in SQLite, and use it in planning. Twelve targeted adaptation episodes (36 total actions, including 12 direct conveyor observations) expose the new local effect after standard-mechanism pretraining. The model is then frozen for held-out evaluation on a disjoint seed range and compared with a full-information BFS oracle that knows the changed rule. This is a bounded mechanism-adaptation test, not evidence of arbitrary mechanism discovery.

This is an MVP increment, not an AGI claim. A green test is not a substitute for inspecting held-out per-seed outcomes and calibration/support evidence.


## M4 integrated generalisation kernel

The M4 general cognitive kernel is routed through `UnifiedCognitiveEngine` using `GeneralTaskAdapter`. Each adapter explicitly maps raw observations into canonical features and declares available action semantics and goal conditions. SQLite stores action-conditioned outcomes without a task identifier in the transition key, allowing a compatible task to reuse learned consequences. Raw task/seed/step experiences and goal progress remain separately attributable.

The kernel plans over supported learned transitions, probes an unknown action when no confident plan exists, records prediction errors, and replans on the next cycle. Contradictory outcomes reduce confidence; the kernel abstains from using a transition below its configured confidence threshold. Goal execution is bounded and restartable.

Run `npm test` to validate transfer across different task identities, canonical representation mapping, uncertainty under conflicting evidence, multi-step planning, recovery/restart, multiple task identities and unified-engine routing.

**M4 qualification:** the first end-to-end transfer fixture uses a small deterministic sequential world and explicitly aligned canonical features/action semantics. It proves cross-task retrieval and execution plumbing, not automatic discovery that two unrelated real-world actions mean the same thing. A cold-start learner can learn online within the same two-step task budget, so this fixture demonstrates pre-task knowledge availability, not a measured reduction in total task actions. Broader task families, stochastic transfer, partial observability and equal-budget transfer benefit remain subsequent evaluation work. This is not an AGI claim.


## M5 autonomous problem-solving engine

M5 adds `AutonomousProblemSolver`, routed through `UnifiedCognitiveEngine.runAutonomousGoal`. Unlike M4's explicitly canonical feature mapping, the solver discovers scalar features recursively from structured observations and excludes episode metadata. It learns competing action-effect hypotheses (numeric deltas, boolean toggles, categorical assignments and unchanged effects), conditioned on the observed categorical context. Evidence counts and confidence are inspectable in SQLite.

When no supported multi-step plan reaches the adapter-declared goal, the solver chooses an experiment using action-effect novelty and hypothesis entropy. It records predicted and observed outcomes, revises effect hypotheses after surprises, and replans on the next cycle. Goal progress, experiments and hypotheses persist across restart. The task adapter supplies only observations, legal actions, a goal predicate and environment stepping; it does not supply feature mappings or action-effect rules.

Run `npm test` for feature discovery, competing hypotheses, active exploration, multi-step held-out planning, restart/recovery and transfer versus a cold-start agent.

**M5 qualification:** feature paths are automatically discovered from structured observations, but goal semantics and the legal action list are supplied by the environment adapter. Effects generalise only within the tested numeric-delta/categorical-context hypothesis family. The deterministic gate-world benchmark is a controlled synthetic test, not broad real-world transfer or an AGI demonstration.


## M6 cross-task knowledge composition

M6 adds `CrossTaskKnowledge`, a persistent knowledge layer over the existing SQLite cognitive store. It stores action effects by canonical operator and concept role rather than task ID, retains evidence counts and source-task provenance, and composes supported effects into bounded multi-step plans. Task adapters provide explicit mappings from local feature names to canonical concept roles and local action names to canonical operators. The target environment can therefore use different vocabulary while reusing effects learned separately in other task families.

The layer records task/action observations, reuses source evidence on a held-out task, explores when no supported plan exists, updates the shared model from observed outcomes, and persists both knowledge and goal progress. It is exposed through `UnifiedCognitiveEngine.runTransferGoal`.

Run `npm test` for separate source-task acquisition, composition in a third held-out task, paired equal-budget transfer versus cold start, SQLite restart, unified-engine routing and paused-goal recovery.

**M6 qualification:** the first experiment demonstrates composition of two learned capabilities (power activation and movement) from two source task identities in a third task with different local action names. Canonical concept/operator mappings are explicitly supplied by adapters. The test measures 3 actions with transfer versus 4 for cold start on one deterministic synthetic target; this is a proof of integration, not broad statistical evidence or automatic semantic discovery. It does not establish arbitrary real-world transfer or AGI.


## M7 reliable autonomous execution under uncertainty

M7 adds `ReliableAutonomy` on top of M6 `CrossTaskKnowledge`, using the same `GeneralCognitiveKernel` SQLite database. It is exposed through `UnifiedCognitiveEngine.runReliableGoal`.

Each adapter supplies legal actions, canonical operators/concepts, a goal predicate, and an action policy containing explicit safety approval, precondition status, risk (0–1), cost and whether bounded exploration is allowed. M7 rejects actions that fail the policy, exceed the configured risk ceiling or repeatedly produce no progress. It executes one action at a time, compares predicted and observed concepts, feeds outcomes back into M6 knowledge, records mismatches, and replans. If no safe supported or explicitly exploration-approved action remains, it abstains.

SQLite records run identity, seed, checkpoints, action decisions, prediction/outcome pairs, confidence, risk, mismatches, abstentions, safety rejections and repeated no-progress counts. A resumed run requires the same task, seed and restored canonical state.

Run `npm test` for safe composition, unified-engine routing, injected no-progress disturbance, mismatch/replan and abstention, restart recovery, policy-contract validation, and six paired held-out seeds comparing guarded and unconstrained execution under the same action budget.

**M7 qualification:** the policy is only as good as the adapter's safety and precondition declarations; this is not a universal safety guarantee. The paired test is a six-seed deterministic synthetic evaluation with an intentionally unsafe shortcut, not a broad stochastic benchmark or an AGI claim.


## M8 integrated general-purpose task runtime

M8 adds `GeneralIntelligenceRuntime`, the end-to-end task orchestration boundary over the existing shared cognitive system. A caller submits a structured task request (request ID, task ID, goal, success-criteria descriptions, action budget and guarded execution mode) with an environment and adapter. The runtime validates the contract and routes execution through `UnifiedCognitiveEngine.runReliableGoal`, M7 `ReliableAutonomy`, and M6 `CrossTaskKnowledge`. All knowledge, checkpoints, audit decisions and task reports use the same SQLite database.

The persistent report contains verified completion status, final canonical concepts, action count, prediction mismatches, abstentions, policy rejections, decision trace, source-task provenance and a rule-generated explanation. A request ID is bound to its task specification. Paused requests can resume only through M7's matching task/seed/state checkpoint validation; completed requests are idempotent.

Run:

```bash
npm test
npm run demo:m8
```

The M8 end-to-end tests include a held-out task with different local action vocabulary that reuses the source tasks' canonical `activate` and `advance` operators; persistent report/idempotency; restart/resume; safe abstention; invalid intake rejection; and six equal-seed comparisons against an unsafe shortcut baseline.

**M8 qualification:** task intent is supplied as structured data, and adapters still define observation concepts, legal actions, canonical operator mappings, safety/precondition policy and goal verification. The system does not yet independently interpret arbitrary natural language, invent its own sensors/actions, or autonomously discover semantic mappings between unrelated domains. The six-seed paired test is a deterministic integration demonstration, not broad real-world generalisation or an AGI claim.


## M9 autonomous representation and action-effect discovery

M9 adds `RepresentationDiscovery` on the same SQLite database as M6–M8. It observes structured state transitions, assigns reusable feature roles for unambiguous changes (boolean enable/disable, numeric increase/decrease and category change), and fingerprints action effects independently of local action names. It stores task-local feature paths, action profiles, effect signatures, evidence counts and source-task provenance. If multiple features share the same inferred role in one transition, a feature changes its inferred role, or a local action produces conflicting effects, the mapping is quarantined as ambiguous rather than silently merged.

The M9 adapter wrapper requires only task identity, observation, legal actions, safety/precondition policy and goal verification. It discovers `concepts` and `operators` itself. An unknown action can be tried only when the environment policy explicitly allows safe exploration. After observing the outcome, M9 learns the representation and canonical effect; M7 feeds that result into M6 knowledge. Later actions can be predicted and planned using the discovered effect. M8 reports the discovered feature/action profiles and ambiguity counts.

Run:

```bash
npm test
npm run demo:m9
```

The held-out demonstration first learns activation and movement effects using `powered/progress` and `engage/advance`, then solves a second task using `motorReady/distanceUnits` and `startMotor/rollForward` without supplying canonical concept or operator maps. The six M9 tests cover held-out discovery/transfer, SQLite restart and resume, ambiguity quarantine, safe probing and abstention, unsafe-action rejection, and conflicting local action identities.

**M9 qualification:** discovery is based on observed effect signatures in structured scalar observations. It does not infer deep semantic meaning from arbitrary data, discover goals, invent new legal actions, or guarantee that two effects with similar signatures are interchangeable in every context. Goal verification and safety policy remain explicit adapter responsibilities. The current role vocabulary is intentionally small; ambiguous or unsupported representations remain task-local. This is a step beyond hand-supplied canonical mappings in the tested task family, not autonomous semantic understanding or an AGI claim.


## M10 semantic intelligence and evidence-backed goal proposals

M10 adds `SemanticIntelligence` to the same SQLite database. It learns typed feature profiles from repeated observations, records co-changing feature relationships across transitions, and proposes candidate goal conditions by contrasting labelled successful and non-successful episodes. Every proposal carries evidence counts, a confidence score and an explicit `proposed-not-verified` status. Insufficient evidence causes abstention rather than a guessed goal.

Run:

```bash
npm test
npm run demo:m10
```

M10.1–M10.6 scope: typed concept profiles; outcome evidence; co-change relations; conservative goal proposals; persistence and idempotent episode identity; integrated demonstration. M10 shares SQLite with the existing M6–M9 stack and can consume M9 representation evidence when supplied. It does not replace the M7 safety policy or adapter goal predicate.

**M10 qualification:** success/failure labels are supplied by the evaluator or task adapter. Correlation/co-change is not proof of causation, feature names are not independently grounded in human meaning, and proposed goals are not automatically adopted or executed. Natural-language goal interpretation, arbitrary semantic equivalence, causal identification and real-world generalisation require separate evaluation. M10 is a semantic-learning research increment, not an AGI claim.

## M11 — Closed-loop goal learning

M11 evaluates M10's structured goal hypotheses against a baseline using paired
candidate/baseline trajectories. Only held-out validation pairs count toward
eligibility. Each arm requires a distinct episode identity; evidence is immutable
and idempotent. The decision gate checks candidate success-rate improvement,
paired wins, delayed goal verification and safety failures. Insufficient evidence
abstains; materially worse outcomes or repeated safety failures reject a candidate.

A candidate can become **eligible for human review**, never automatically active.
Explicit approval only authorizes a later guarded trial; M7 safety policy and the
task adapter's goal verifier remain authoritative. Evaluator-supplied delayed and
safety labels must be independently measured. The included M11 demo uses
deterministic synthetic evaluator reports to exercise the evidence gate; it is
not a real-world performance claim.

Run:

```bash
npm test
npm run demo:m11
```


## M12 — Autonomous experimental learning

M12 adds `AutonomousExperimentalLearning` on the same SQLite database as M11.
An environment adapter compiles the registered M10 hypothesis into a candidate
policy, supplies a baseline policy, and executes each policy on a fresh isolated
episode for the same seed. Candidate and baseline runs are paired; execution
reports and evaluator-provided safety, delayed-goal and optional reward labels
are persisted per arm before complete pairs are ingested into M11.

Training cases are allocated adaptively by stratum using Beta-Bernoulli posterior
variance and a coverage bonus. Validation cases are disjoint, never used to tune
the training allocation, and are evaluated in a fixed order. Only M11's held-out
validation gate can make a proposal eligible for human review. M12 never
activates a goal or overrides M7's guarded execution and safety policy.

Experiments are identified by a stable ID and bound to their task, proposal,
policy IDs, seed partitions and action budget. Completed arms survive interruption;
rerunning the same specification resumes missing arms and does not rerun
completed ones. Conflicting reuse of an experiment ID is rejected.

Run:

```bash
npm test
npm run demo:m12
```

**M12 qualification:** the runner relies on the adapter to create fresh,
independent environment instances for each invocation, preserve seed/split
provenance, compile a meaningful policy from the M10 hypothesis, and provide
trustworthy outcome and delayed/safety labels. The included CI demo is a
deterministic synthetic fixture that validates the experiment loop and
persistence; it is not an external-world evaluation, causal identification,
or an AGI claim. Adaptive allocation orders the supplied training pool; it
does not generate new environment seeds or prove statistical independence.


## M13 — Real Key-Lock environment learning and transfer

M13 connects the M12 paired experiment controller to the repository's actual
`KeyLockEnvironment` and `KeyLockAgent`, rather than a synthetic episode adapter.
It first learns standard movement/key dynamics through environment interaction,
then adapts to a changed two-cell conveyor transition using a bounded, logged
probe budget. M10 receives outcome labels from actual simulator executions and
produces the `goalReached: prefer true` proposal used to register the experiment.

The M12 adapter runs the learned candidate and a conventional incremental-map
plus one-cell BFS baseline on paired seeds. Both receive the same radius-1
partial-observation sensor and action budget. Candidate model updates are
permitted during the training split only. Validation uses unseen, disjoint
conveyor layouts and a frozen transition model; the agent may build a fresh
per-episode map from its sensor, but may not update transition counts. Each
candidate action passes a legal-action allowlist and per-episode action-budget
guard before execution. M11 receives only the held-out validation evidence.

Run:

```bash
npm test
npm run demo:m13
```

The CI artifact includes training and validation success rates, mean action
counts, safety failures, the learned conveyor prediction, seed partitions,
M10 hypothesis evidence, M11 decision, and a check that validation did not
change transition-experience counts. The test reopens SQLite and verifies that
the learned two-cell conveyor transition survives restart.

**M13 qualification:** this is a simulator-grounded experiment using the actual
Key-Lock environment implementation, not a physical robot or external real-world
test. The changed mechanism is exposed through a bounded, targeted probe; this
does not yet prove spontaneous discovery of arbitrary unknown mechanisms.
The action guard is M7-compatible but is not a universal safety guarantee.
The conventional baseline receives the same partial sensor and action budget.
The full-information shortest-path oracle remains a separate reference, not
the paired baseline. No candidate goal is automatically activated.


## M14 goal-directed exploration and planner regret

M14 adds a goal-directed frontier selector to the M13 partial-observation learner. Instead of taking the first reachable unknown frontier, it scores reachable frontiers using travel cost, estimated remaining distance to the visible goal, and local information gain. Unsupported known transitions remain explicit probes and are never treated as traversable edges.

The M14 experiment runs the original M13 frontier policy and the goal-directed policy in isolated SQLite databases, using identical training and held-out validation seeds, the same Key-Lock environment, the same action budget, the same M10–M12 evidence gates, and a conventional partial-map BFS comparison. It reports per-seed action savings, success, safety failures, and whether the model remained frozen during validation.

Run:

```bash
npm run demo:m14
```

**M14 qualification:** this is a controlled simulator comparison, not a physical-world test. A goal-directed frontier score is a heuristic; it is not guaranteed to improve every layout. The report must be judged by paired held-out results, not by the fact that the new policy exists. M11 promotion and human-review gates remain unchanged.

## M15 risk-aware multi-step predictive planning

M15 adds a bounded Dijkstra planner over complete action-conditioned state trajectories. Each transition is simulated using the persisted learned model; path cost includes action count, predictive confidence and evidence support. Unsupported or conflicting transitions are never assumed traversable. The runtime executes only the first action, checks the next observation against the predicted state, and replans. If no supported plan exists, it falls back to the existing guarded M13 exploration policy.

The M15 experiment compares M13 control, M15 treatment and the conventional partial-map BFS baseline on identical training and untouched held-out conveyor layouts, using separate SQLite databases. The transition model is frozen during validation; local observation maps may still update. The report includes paired per-seed action counts, safety outcomes, prediction mismatches, replanning and search diagnostics. A passing test or successful episode does not itself qualify M15 for promotion; held-out comparative evidence and M11 review gates remain required.

Run: `npm run demo:m15`.

## M15.1 planner diagnostics

M15.1 adds passive diagnostics to the unchanged M15 planner. It counts map-frontier gaps, missing or conflicting learned transitions, predicted blocked transitions, invalid predicted positions, search-bound exits, and supported transitions. It reports these by pre-key/post-key phase and held-out episode, and classifies the M13 fallback as frontier probing, unsupported-transition probing, known-model planning, or no action. It does not change planning costs, confidence thresholds, expansion limits, action selection, or fallback behavior.

Run: `npm run demo:m15.1`. The CI artifact is `m15-1-planner-diagnostics-report`. This is a diagnostic increment, not a claimed performance improvement.


## M15.2 — Coverage-driven predictive planning

M15.2 preserves the bounded M15 predictive planner and its conservative safety rules. When no complete supported plan exists, it searches reachable states using only known, model-supported transitions, then ranks unknown map edges and known-but-unlearned action-conditioned transitions by information gain per action. Unknown cells are probed only as the next executed action; observed outcomes remain the source of truth. Conflicting transitions are candidates for additional evidence but are never traversed as if supported. A transition probe is attempted at most once per episode and model context.

## M15.2.1 — Goal-directed coverage efficiency

M15.2.1 ranks reachable evidence gaps using information gain divided by estimated total route cost: travel to the evidence gap plus Manhattan distance from that gap to the goal. Reachability still traverses only supported transitions, and only the first selected action is executed. Its independent paired validation uses seeds 13501–13560.

Run: `npm run demo:m15.2`. CI artifact: `m15-2-1-coverage-efficiency-report`.


## M15.3 — Action-level planning-efficiency diagnosis

M15.3 adds passive per-episode telemetry to explain the remaining action-cost gap between learned planning and the conventional incremental-map BFS baseline. It separates predictive-plan actions, travel toward map frontiers, direct frontier probes, travel toward missing transition evidence, direct transition probes, and fallback actions. It also records newly observed map coverage, goal-distance movement, and position revisits. Telemetry reads only public observations and completed action results; it does not influence action selection, model updates, safety checks, or evaluation thresholds.

The M15.3 experiment reuses the M15.2.1 planner unchanged, keeps the training partition fixed, and evaluates on fresh paired seeds 14501–14560 against the M13 control and conventional partial-map BFS. Its purpose is diagnosis, not a claimed efficiency improvement. Any subsequent planner optimization must be a separate increment with frozen criteria and independent validation.

Run: `npm run demo:m15.3`. CI artifact: `m15-3-planning-efficiency-report`.


## M15.3.1 — Coverage-efficient routing

M15.3.1 adds a bounded target-continuity cost to coverage selection. When repeated replanning finds several reachable evidence targets, it avoids switching targets for a marginal score gain; a materially better candidate can still win when its information gain justifies the switch cost. The route to a target continues to use only supported learned transitions, and only the first action is executed. Passive telemetry measures Manhattan distance to the selected target before and after each completed action, separately from goal-distance movement. The independent paired validation uses fresh seeds 15501–15560 and retains M13 and conventional partial-map BFS comparators. No safety threshold is relaxed and no automatic promotion occurs.

Run: `npm run demo:m15.3.1`. CI artifact: `m15-3-1-coverage-routing-report`.


## M15.3.2 — Target-continuity ablation

M15.3.2 isolates the M15.3.1 target-switch penalty rather than introducing another planner change. It compares the unchanged selector (`targetSwitchCost=0`) with the M15.3.1 candidate (`targetSwitchCost=1`) on identical held-out seeds in two independent batches (16501–16560 and 17501–17560), using the same fixed training seeds (10501–10512). Each arm uses separate persistent SQLite databases; validation models remain frozen. Reports include paired action wins/ties/losses, per-seed success and safety, target-switch counts, target-distance progress, prediction mismatches, and the conventional partial-map BFS gap. The cost-one candidate is only eligible for review if both batches show positive paired action savings, fewer target switches, and no success, safety, or prediction regression. No automatic promotion.

Run: `npm run demo:m15.3.2`. CI artifact: `m15-3-2-target-continuity-ablation-report`.


## M15.3.3 — Target-selection mechanism diagnostics

M15.3.3 instruments the candidate-ranking decision directly. It records the number of decisions with a previous target, whether that target remains a candidate, the number of penalty-eligible candidates, and whether the penalty changes the winning objective. The M15.3.2 CI artifact contains these counters. Across its two 60-seed replications, the previous target remained a candidate in 808/1,805 and 760/1,756 decisions respectively. With cost one, the penalty changed the winning candidate once in each batch (1/1,877 and 1/1,828 decisions). The penalty was therefore applied to many candidates but rarely changed the winner. The cost-zero and cost-one arms remained tied on all 120 paired action outcomes.

Run: existing M15.3.2 experiment. CI artifact: `m15-3-2-target-continuity-ablation-report`. This is mechanism diagnosis, not evidence that target continuity improves efficiency.

## M15.3.4 — Persistent evidence objectives

M15.3.4 gives evidence targets stable identities across replanning. Map-frontier objectives are identified by the unknown cell; transition objectives are identified by target tile, key state and action, independent of the route or coordinates from which they are approached. The episode-local registry tracks objectives as active, dormant or completed. A map objective completes when its cell becomes known; a transition objective completes when the learned model supports that action-conditioned context. An objective that is temporarily absent from the reachable candidate set becomes dormant rather than being incorrectly treated as completed. Dormant objectives can resume if they become reachable again.

This registry is episode-local working memory, not durable cross-restart storage. Learned map and transition evidence continue to use the existing SQLite persistence. The selector still traverses only supported transitions, executes only the first selected action, and treats environment feedback as authoritative. Target-switch cost remains experimental; the default remains zero until paired held-out evidence supports a change.

The M15.3.4 paired experiment uses new training seeds 11501–11512 and two new 60-seed validation batches (18501–18560 and 19501–19560), separate databases per arm, frozen validation models, and the conventional partial-map BFS comparator. It reports objective creation/completion/dormancy/resumption alongside ranking changes, paired actions, safety and prediction checks. No automatic promotion.

Run: `npm run demo:m15.3.4`. CI artifact: `m15-3-4-evidence-objectives-report`.
