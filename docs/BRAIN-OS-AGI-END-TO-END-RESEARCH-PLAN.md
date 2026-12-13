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

### M1 — Finish the current Sprint 1 uncertainty/support diagnosis
**Next increment: E1.2.2 continuous uncertainty and support diagnostic.**
- Refresh PR #135 head and exact-head CI/E2E status before work.
- Inspect and parse the latest retained E1.2.1 artifact.
- Freeze production and candidate estimators, planner, memory gate and action policy.
- Measure residuals against continuous goal-relative radius, nearest-neighbour distance, effective local support, action, predicted uncertainty and interval width.
- Report calibration only on supported queries separately from support-envelope/abstention rates.
- Separate naturally distributed evaluation from deliberately region-stratified diagnostic sampling.
- Use fresh, disjoint calibration, validation and untouched test seeds.
- Add tests, reproducible runner, retained artifact and plan/results notes.

**Exit:** a reproducible explanation of where uncertainty is miscalibrated and where estimates lack support. This diagnostic alone cannot promote a model.

### M2 — Demonstrate decision value, not just prediction accuracy
- After M1 identifies and resolves the measurement issue, run E2 shadow evaluation and E3 equal-budget intervention/policy comparison.
- Compare model-only, memory-assisted, random and simple conventional baselines on paired untouched seeds.
- Measure action changes, task outcomes, sample efficiency, uncertainty, abstentions and transfer stress.
- Keep the existing production policy authoritative unless a predeclared promotion gate passes.

**Exit:** a statistically meaningful decision improvement on held-out cases, no material regression under declared shifts, and reproducible evidence. If it fails, retain the negative result and revise the hypothesis.

### M3 — Deliver the first small end-to-end Key-Lock system
- Reuse the strongest validated runtime, memory and learning components; do not merge whole diverged branches by default.
- Implement the minimum shared loop in Section 3, with SQLite persistence and restart.
- Keep the task environment small and observable; do not add chess or language complexity yet.
- Include a baseline suite, held-out instances and equal-budget comparisons.

**Exit:** a user can give a new bounded Key-Lock task, observe the system learn and act, inspect why it acted, restart it, and verify that learned experience changes subsequent behavior.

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

Start **M1 / E1.2.2 continuous uncertainty and support diagnostic** on the current Sprint 1 research branch after refreshing its head, exact-head checks and latest artifact. Keep all estimators and policy frozen. Do not start E2/E3 until the diagnostic explains the support/calibration failure and a predeclared decision gate is agreed.

**The near-term success measure is not “AGI achieved.” It is one small, reproducible, restartable learning system that improves on fair baselines and then transfers to a second structurally different task.**
