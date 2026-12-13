# BRAIN-OS — End-to-End-First AGI Research Plan

**Date:** 2026-12-13  
**Status:** Active research plan; documentation-only baseline. No runtime code, experiment result, branch, or existing pull request is changed by this plan.  
**Objective:** Build and test a small, CPU-first, general-purpose learning system. Establish one complete working outcome before expanding cognitive complexity.

## 1. Research objective

Develop one shared cognitive system that can learn useful internal representations from experience, predict consequences, select actions, retain and revise knowledge, detect uncertainty, learn from feedback, and transfer what it has learned to unfamiliar tasks. It must run on ordinary home hardware.

An LLM/Qwen may be an optional language interface or experimental assistant. It must not secretly supply the core world model, learned knowledge, or decision policy. The same cognitive core—not separate task-specific brains—must support different task families.

**AGI is the research ambition, not an achieved capability.** A passing test validates only the behavior and conditions tested.

## 2. Delivery principle: one small end-to-end outcome first

Use this sequence for every increment:

1. Define one observable user-level outcome.
2. Implement the smallest complete path through the shared cognitive loop.
3. Run it from input to outcome, including feedback and persistence/restart where relevant.
4. Compare against simple baselines with equal data, action and compute budgets.
5. retain reproducible code, tests, seeds, metrics and failure cases.
6. Mark the result as demonstrated only within its tested scope.
7. Improve one bottleneck at a time without breaking the end-to-end regression.

Do not create more disconnected demonstrations, parallel cognitive cores, or elaborate neuron models unless an experiment shows a measurable benefit to the shared system.

## 3. First end-to-end outcome

**Initial outcome:** a small agent learns to solve an unfamiliar instance of a bounded Key-Lock / state-transition task from observations and actions, rather than receiving the solution rules or a hand-authored plan.

The complete path must be:

`task input -> observation -> representation -> memory/world model -> prediction -> action selection -> action -> observed outcome -> learning -> persistent state`

Minimum acceptance:
- Starts from a clean task instance with no task-specific answer or hidden-state access.
- Learns from a fixed, declared experience budget.
- Predicts the consequences of candidate actions better than persistence and action-blind baselines on held-out instances.
- Selects actions that outperform random and a simple conventional learner under equal budgets.
- Handles a changed layout/rule or a held-out combination without task-specific code changes.
- Detects unsupported/uncertain states and safely explores or abstains rather than inventing confidence.
- Restarts with retained learned knowledge and demonstrates that it is actually reused.
- Reports CPU, RAM, wall-clock time, storage and experience count on a normal home machine.

Key-Lock is the first compact test because it exercises perception, state representation, action consequences, memory, planning and feedback in one observable loop. Chess is a later scaling test, not the first acceptance gate.


## 3A. Integrated-first implementation specification

This section controls delivery. It supersedes any interpretation of M1/M2 as prerequisites that must finish before the first integrated program. Focused diagnostics such as E1.2.2 remain useful, but must not delay the thin end-to-end MVP.

### Product shape
- One TypeScript/Node.js application and one command-line entry point.
- One embedded SQLite database; no network service, distributed runtime, GPU, Neo4j or LLM requirement.
- One shared cognitive loop used by every task adapter.
- One experiment/evaluation runner recording seeds, budgets, metrics and artifacts.
- Modules are in-process components with explicit interfaces, not separately deployed agents.
- Reuse existing code only after inspecting its contracts and tests. Do not wholesale merge historical branches or make the MVP depend on a stacked PR.

### Minimal repository shape

    src/
      app.ts
      core/contracts.ts
      core/cognitive-loop.ts
      core/runtime.ts
      cognition/encoder.ts
      cognition/representation.ts
      cognition/episodic-memory.ts
      cognition/knowledge-store.ts
      cognition/world-model.ts
      cognition/uncertainty.ts
      cognition/curiosity.ts
      cognition/planner.ts
      cognition/learner.ts
      storage/sqlite.ts
      tasks/task-adapter.ts
      tasks/key-lock/
      evaluation/runner.ts
      evaluation/metrics.ts
    tests/unit/
    tests/integration/
    tests/e2e/

This is a guide, not a file-count target. Combine files if that simplifies the first implementation. Do not create empty abstractions or speculative frameworks.

### Shared data contracts
Every module uses common, versioned contracts:
- Observation: taskId, episodeId, step, raw observation, observedAt, provenance.
- Representation: observationId, feature values, learned factor identifiers, encoderVersion.
- ActionOption: actionId, parameters, environment-supplied legality, estimated cost.
- Prediction: actionId, predicted next representation/outcome, uncertainty, support score, modelVersion.
- Experience: observation, representation, selected action, observed result, goal progress, prediction error, seed, provenance.
- Goal: observable success condition, constraints and budget.
- Decision: selected action, alternatives considered, predicted outcomes, uncertainty and reason codes.

No learner may read hidden simulator state, future observations, test labels or the task solution. The adapter exposes only the current observation, legal actions and result of an executed action.

### SQLite persistence
Use migrations and transactions. Initial tables cover episodes, observations, representations, actions, experiences, predictions, prediction errors, entities, relations, knowledge items, model versions and experiment runs. Persist provenance sufficient to reproduce a decision and identify which experiences updated a model. Keep experience history append-only; summaries may be rebuilt. A restart test must prove retained knowledge changes later predictions or decisions, not merely that database rows remain.

### One shared cognitive cycle
1. Receive and validate the current observation.
2. Encode it using the current representation model.
3. Retrieve relevant episodic and semantic knowledge.
4. Enumerate legal actions from the environment.
5. Predict each action's likely multi-step consequence using the world model and bounded planner.
6. Estimate uncertainty and support; flag novelty, contradiction or distribution shift.
7. Select an action balancing goal progress, cost, risk and information value. Weak support triggers a declared safe exploration/abstention rule.
8. Execute only through the task adapter.
9. Compare the observed result with the prediction and calculate prediction error.
10. Update representation, world model, memory and confidence using only the verified outcome.
11. Persist the complete experience and decision trace.
12. Repeat until goal, budget or safety stop; report outcome and resource use.

The first version may use online statistics, nearest-neighbour retrieval, linear/action-conditioned predictors and shallow bounded search. Prefer transparent baselines over sophisticated unvalidated models. Represent multi-step consequences even if the initial planning horizon is short.

### First Key-Lock acceptance contract
1. Clean start: initialise a new database and solve an unfamiliar generated instance without a task-specific answer, hand-authored route or hidden-state access.
2. Complete loop: log observation, representation, prediction, action, result, update and stop reason.
3. Learning: prediction error or task performance improves with experience on held-out instances relative to a declared no-learning baseline.
4. Decision value: outcomes beat random and at least one simple conventional baseline under the same observation/action/compute budget. Prediction improvement alone does not count as decision improvement.
5. Transfer: test held-out layouts and at least one changed combination/rule with no task-specific code change.
6. Uncertainty: report calibration and support separately; unsupported states trigger declared safe behavior. Aggregate coverage alone is insufficient.
7. Restart/reuse: restart the process; retained experience measurably affects a later prediction or decision.
8. Reproducibility: fixed seeds, disjoint training/validation/untouched test sets, machine-readable results and exact commit recorded.
9. Efficiency: report wall time, CPU, peak RAM, database size and interactions on the declared home machine.
10. Regression: unit, integration and end-to-end suites pass on the exact candidate commit.

A single successful episode is not acceptance. Report per-seed outcomes and confidence intervals where sample size permits. Keep claims limited to the tested synthetic environment.

### Build order inside the single MVP
A. Contracts, CLI, task adapter and SQLite migration.
B. One cognitive loop with memory, simple predictor, uncertainty and action selection.
C. Outcome-driven updates and restart/reuse.
D. Bounded multi-step planning and information-seeking choice.
E. Held-out evaluation, baselines, artifact and resource report.

Every step lands in the same integrated application and keeps the previous end-to-end path runnable. This is implementation order, not a sequence of separate products.

### Explicit non-goals for the first MVP
No chess, Thirukkural, general web research, autonomous code modification, multi-agent swarm, deep neural network, biologically inspired neuron substrate, GPU, LLM dependency or AGI claim. Add these only after the same core passes the first task and the next task can use the shared adapter/contracts.

## 4. Shared cognitive architecture

Keep each component small, explicit and replaceable. All components must exchange typed observations, predictions, actions, outcomes, provenance and uncertainty.

1. **Input/perception:** encode observations without leaking hidden simulator state.
2. **Representation learning:** discover compact, prediction- and control-relevant factors; do not rely only on supplied features.
3. **Episodic memory:** persist experiences (observation, action, outcome, context, timestamp, provenance).
4. **Semantic/relational memory:** reusable concepts, entities and validated relations in the existing SQLite knowledge store.
5. **Predictive world model:** predict state changes under candidate actions and track residual error.
6. **Causal/intervention learning:** distinguish association from intervention-supported effects and expose identifiability limits.
7. **Active learning:** choose informative experiments only when the hypothesis and uncertainty model are adequate; compare against random exploration.
8. **Planner/controller:** compare short action sequences against goals, cost, risk and uncertainty.
9. **Metacognition:** detect novelty, low support, calibration failure, contradiction and distribution shift; trigger abstention or further learning.
10. **Feedback and consolidation:** learn from verified outcomes, revise knowledge with provenance, retain history and test forgetting.
11. **Language interface:** optional Qwen/LLM adapter. Provider output is a proposal until checked against learned knowledge or independent evidence.
12. **Runtime/resource control:** enforce bounded execution, persistence, reproducibility and CPU/RAM limits.

The shared SQLite store remains the embedded persistence baseline. Do not introduce Neo4j or distributed infrastructure as a prerequisite.

## 5. Evidence status — baseline at plan creation

Statuses are intentionally conservative and scoped.

| Research area | Current evidence | Status and next question |
|---|---|---|
| E001/E002 collective-cell experiments | Many bounded experiments through E002.18 | Historical research foundation; audit benchmark evidence before claiming scientific acceptance |
| E003 hypothesis/experiment/revision | Repeated synthetic discovery and held-out experiments | Demonstrated within bounded synthetic tasks; open-world discovery unproven |
| E004 SQLite/knowledge graph/activation/classification | Persistent typed knowledge, relations, activation and retrieval tests | Useful storage/retrieval foundation; not general semantic understanding |
| E005 evidence-based revision | Benchmark and append-only revision persistence foundations | Shared autonomous revision policy and independent evaluation remain incomplete |
| V0.3 task runtime | Goal/task contracts, bounded planning/execution, recovery, approval and evidence trace | Strong runtime foundation in unmerged branches; broad autonomous goal decomposition not demonstrated |
| A0/A1 | Feedback, external evidence, web research and claim validation experiments | Diverged branches; extract validated capabilities, do not wholesale merge |
| E2E-4 to E2E-10 | Synthetic representation, prediction, interventions, causal and hidden-variable experiments | Useful bounded evidence; candidate families, calibration, missingness and transfer limits remain |
| EHN/R001/R002 | Associative/temporal/plasticity and reservoir comparisons | Exploratory only; no neuron/reservoir mechanism promoted without equal-budget integrated benefit |
| Sprint 1 integrated loop | Online learning, predictive model, SQLite persistence and restart; memory improves some prediction results but has not improved decisions over model-only | Genuine narrow end-to-end foundation; action-utility and uncertainty gates remain unresolved |
| Language / Thirukkural | Prototype and optional Qwen-backed paths | Application prototype; independent semantic learning and explanation validation remain open |
| Cross-domain transfer / AGI | No convincing held-out cross-domain result | Unproven |

### Important Sprint 1 evidence and current blocker

Sprint 1 has demonstrated a controlled online learning and persistence loop. Earlier held-out prediction improved over persistence (MAE 0.037276 vs 0.167924), and the learned policy beat random in 20/20 episodes in that specific synthetic environment. Later memory-assisted experiments showed that better prediction did not translate into better decisions; model-only remained the decision baseline.

Sprint 1.1.4's utility gate accepted zero proposals because uncertainty was severely under-scaled. E1.2.1 then found residual heterogeneity inside coarse action/region groups and insufficient far-region support. Its conditional calibration gate failed. Neither estimator nor planner was promoted.

At plan creation, PR #135 is open/draft/unmerged at head `897f3806f5fb030c33bb37c98c0296a73999b9ee`; the recorded exact-head CI and E2E workflows passed. The detailed E1.2.1 metrics currently documented come from artifact source head `c4948089347ded26965208efbd6f8e2f9c4fa4e6`; the latest-head artifact must be inspected before treating those detailed metrics as reproduced at the current head.

## 6. Agile research roadmap

### M0 — Establish this plan as the working research baseline
- Preserve PR #106, PR #133, PR #135 and every existing experiment/branch.
- Use this plan as the decision framework; update evidence and next actions as research proceeds.
- No merge, branch deletion or experiment-data reuse is implied.

**Exit:** one plan identifies the target outcome, shared architecture, evidence status, gates and ordered research increments.

### M1 — Build the integrated Key-Lock MVP (highest priority)

Build the first complete program according to Section 3A. This is the earliest user-visible outcome and must not wait for E1.2.2, E2 or E3 to finish.

- Inspect existing runtime, SQLite, memory and Sprint 1 code for reusable components and their exact contracts; reuse selectively.
- Define shared contracts and one task adapter; implement all core modules as thin in-process components.
- Connect the complete cognitive loop, outcome-driven updates and persistent restart.
- Include a simple predictor, explicit uncertainty/support behavior and bounded multi-step action evaluation.
- Run a clean-start Key-Lock end-to-end episode, then a reproducible held-out suite with random and conventional baselines.
- Retain the full decision trace, machine-readable metrics and resource profile.
- Keep existing PRs/branches untouched; implement on a fresh, clearly scoped branch from a chosen stable base after checking its exact-head tests.

**Exit:** all acceptance criteria in Section 3A pass, or the failure is precisely measured and retained as the next improvement target. Do not call a partial pass an integrated success.

### M2 — Improve the weakest measured capability in the integrated loop

Use M1 evidence to select one bottleneck only: representation, prediction, support/uncertainty, planning, exploration, memory retrieval or persistence. Make one controlled change at a time.

- Preserve a frozen baseline and untouched test partition.
- Compare equal experience/action/compute budgets against the baseline and simple alternatives.
- Require improvement in end-to-end task outcome or transfer, not only an internal metric.
- Keep regression tests and the original end-to-end benchmark runnable.

**Exit:** reproducible improvement in the chosen capability without material regression elsewhere. Otherwise reject or revise the candidate.

### M3 — Complete targeted uncertainty and decision-value diagnostics (parallel, non-blocking)

E1.2.2 remains valuable, but it no longer blocks the integrated MVP.

- Refresh PR #135 head and exact-head CI/E2E status before any experiment based on it.
- Keep production and candidate estimators, planner, memory gate and action policy frozen for the diagnostic.
- Measure residuals against continuous goal-relative radius, nearest-neighbour distance, effective local support, action, predicted uncertainty and interval width.
- Report natural-distribution evaluation separately from region-stratified diagnostic sampling.
- Separate calibration on supported queries from support-envelope/abstention rates.
- Use fresh, disjoint calibration, validation and untouched seeds.
- Record how findings apply to the MVP uncertainty module; do not automatically transplant a candidate estimator.

**Exit:** reproducible evidence explaining calibration and support failure modes. No estimator promotion without the normal scientific gates.

### M4 — Test representation discovery, causal learning and transfer
- Remove supplied latent features/rules where feasible; learner sees only observations and actions.
- Test held-out combinations, changed mechanisms, partial observations and sensor shifts.
- Test whether the system discovers useful abstractions and interventions, not merely selects among a supplied candidate family.
- Evaluate continual learning, retention and forgetting across sequential tasks.

**Exit:** evidence of transfer to structurally new instances under a fixed experience budget, compared with simple and conventional online learners.

### M5 — Reuse the same core across a second task family
- Add Thirukkural Tamil-to-English meaning and explanation as a knowledge/composition task, using the same memory, evidence and learning interfaces.
- Qwen may provide optional candidate interpretations; the core must store provenance, compare alternatives and validate explanations against source text and independent checks.
- No separate translation engine or task-specific hidden answer store.
- Then test a structured research task with evidence retrieval, hypothesis, verification and revision.

**Exit:** the same core contracts and learned knowledge mechanisms support more than one task family. This is a transfer milestone, not proof of broad language understanding.

### M6 — Home-machine efficiency and robustness
- Profile on a declared ordinary Windows/home-machine configuration.
- Measure CPU, peak RAM, latency, disk growth, energy proxy if available, learning throughput and restart time.
- Compare compact models and data structures; avoid GPU/cluster requirements unless evidence demands them.
- Test noisy observations, missing data, contradictory evidence, restart interruption and resource limits.

**Exit:** repeatable end-to-end performance within declared home-machine resource limits and documented failure behavior.

## 7. Mathematical model catalogue and promotion rules

Maintain a small catalogue; every model must map to a tested cognitive capability.

- **M1 Representation:** online compact state factors optimised for prediction/control, with stability and ablation tests.
- **M2 World model:** action-conditioned next-state/outcome prediction; compare persistence, action-blind, linear and nonlinear baselines.
- **M3 Uncertainty:** predictive residual/variance, calibration, support and abstention; calibration must be checked conditionally and under shift.
- **M4 Causal learning:** hypotheses, interventions, effect estimates and explicit identifiability/missingness limits.
- **M5 Information gain:** expected reduction in uncertainty; compare with random and simple heuristics.
- **M6 Continual learning:** online updates, replay/consolidation and retention/forgetting measurements.
- **M7 Planning:** multi-step action evaluation with equal-budget comparisons and risk constraints.
- **M8 Meta-learning:** adapt learning strategy from experience; test on held-out task families.
- **M9 Compositional abstraction:** learn reusable parts/relations and test unseen combinations.
- **M10 Hierarchical temporal reasoning:** represent events, subgoals and temporally extended actions; add only when flat planning demonstrably fails.

A mathematical model is not accepted because its equation is elegant or its unit tests pass. Promotion requires:
1. a clear capability claim and assumptions;
2. a reproducible implementation and tests;
3. independent calibration/validation/untouched evaluation;
4. comparison to a simple baseline and ablation;
5. measurable improvement in the integrated end-to-end outcome;
6. no material regression on previously validated tasks;
7. bounded compute and memory cost.

Neuron types, reservoirs and biologically inspired mechanisms remain optional research candidates. Promote only after an equal-budget ablation shows an integrated cognitive benefit.

## 8. Scientific evaluation contract

Every experiment records:
- hypothesis, task distribution, environment version and success metric;
- training, calibration, validation and untouched test partitions;
- random seeds and fixed experience/action/compute budgets;
- baselines, ablations and paired comparisons;
- uncertainty intervals, subgroup performance, support and abstention;
- failures, negative results, limitations and leakage checks;
- source commit, exact-head CI/E2E run IDs and retained machine-readable artifact;
- CPU, RAM, elapsed time and storage where relevant.

Do not tune on untouched tests. Do not turn synthetic success into real-world claims. Do not use a task-specific handler as evidence of general reasoning. Report separately: **implemented**, **validated**, **integrated**, and **generalised**.

## 9. Research operating rhythm

Use short, outcome-oriented increments:
- **Plan:** one hypothesis, one end-to-end outcome, one predeclared gate.
- **Build:** minimum code and tests needed to test that hypothesis.
- **Run:** fresh deterministic experiment and exact-head CI/E2E.
- **Inspect:** read actual artifact metrics, not only workflow green status.
- **Decide:** promote, revise, or reject; preserve negative results.
- **Update:** this plan, the increment plan/results, and PR summary.
- **Next:** choose the single highest-value blocker.

Do not run several overlapping research tracks merely to show activity. Parallel work is allowed only when it does not share mutable models/test sets and has a clear integration purpose.

## 10. Repository governance and preservation

- Existing branches and PRs are research history; preserve them.
- PR #106 (code-audited agile roadmap), PR #133 (AGI solution/math roadmap, closed unmerged), and PR #135 (Sprint 1) are source material, not automatic merge candidates.
- Extract proven capabilities deliberately; do not wholesale merge diverged A0/A1, E2E or EHN stacks.
- Never merge, close, retarget or approve a PR without explicit user approval.
- Keep experiment seeds and untouched test sets isolated.
- Long-term workflow direction remains three canonical workflows: **BRAIN-OS CI**, **BRAIN-OS Release Validation**, and **BRAIN-OS Monitor**. Consolidate only through a separately reviewed change; do not silently rewrite workflow policy during research.

## 11. Immediate next action

Start **M1: integrated Key-Lock MVP**. First audit the current stable runtime/SQLite/Sprint 1 foundations and choose a clean base commit; then create one implementation branch and build the single application to the Section 3A contracts. Do not wait for E1.2.2 or complete E2/E3 research first. Keep E1.2.2 as a separate frozen diagnostic that can inform the uncertainty module without blocking the MVP. No existing PR is merged, closed, retargeted or approved without explicit user approval.

The first demo should run with one documented command from a clean database, print decisions and outcomes, save experience, restart and show retained learning being reused. The first report must include baseline comparisons and actual held-out metrics, not just a successful demonstration.

**The near-term success measure is one small, reproducible, restartable integrated learner that improves on fair baselines. Only then expand the same core to a second structurally different task. AGI remains the research ambition, not a current claim.**
