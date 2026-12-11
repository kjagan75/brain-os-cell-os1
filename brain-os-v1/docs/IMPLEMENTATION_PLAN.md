# BRAIN-OS V1 Implementation Plan

Status: active new solution plan  
Date: 2026-12-11  
Principle: agile, end-to-end first; CELL-OS deferred

## 1. Repository boundary

All previous documents, experiments, runtime code, branches, and open PRs remain as legacy/reference work. V1 lives only under brain-os-v1/. Do not move, delete, rename, rewrite, or import old runtime modules as part of this plan.

The new branch is based on the latest V0.3.16 development branch to retain the prior repository history and code. The V1 implementation is independently namespaced.

## 2. Delivery strategy

Build one small working vertical slice, then expand it. Do not create six disconnected subsystems or spend weeks on architecture-only work.

Each increment must:
1. run locally on CPU;
2. have a simple command to reproduce;
3. persist state in SQLite where applicable;
4. include automated tests;
5. report measurable outcomes;
6. update this plan with evidence, not optimistic status.

## 3. Milestones

### M0 — Clean V1 foundation

Status: started in this branch.

- [x] Create independent V1 directory.
- [x] Write the intelligence model.
- [x] Write this implementation plan.
- [x] Create a dependency-free Node.js package using built-in SQLite.
- [ ] Run tests on the target local machine.
- [ ] Verify restart persistence on the target local machine.

Acceptance: V1 can be installed/run without changing existing project code; tests pass on Node.js 22.13+.

### M1 — Experience to learned representation

- [x] Accept numerical observations with stable dimensions.
- [x] Learn online prototype concepts without semantic labels.
- [x] Persist concept prototypes and experience assignments.
- [ ] Evaluate concept discovery against known synthetic ground truth.
- [ ] Measure sensitivity to feature scale, noise, and novelty threshold.
- [ ] Compare against nearest-neighbour and fixed-threshold baselines.

Acceptance: the model discovers repeatable groups without supplied class names, with documented precision/recall or clustering metrics and resource cost.

### M2 — Temporal world model

- [x] Learn concept transition counts from sequences.
- [x] Predict a likely next concept from prior transitions.
- [ ] Evaluate on repeated, held-out sequences.
- [ ] Add transition uncertainty rather than only a most-frequent successor.
- [ ] Compare against persistence and frequency baselines.

Acceptance: prediction is better than simple baselines on a predeclared sequence task, including held-out sequences.

### M3 — Prediction-driven learning

- [x] Record predictions and actual outcomes.
- [ ] Track error by concept, context, and sequence.
- [ ] Detect sustained prediction degradation.
- [ ] Add controlled representation/model revision.
- [ ] Prove that revision improves held-out performance without damaging prior tasks.

Acceptance: a new observation can trigger a justified update, and regression tests show no unacceptable forgetting.

### M4 — Representation quality and transfer

- [ ] Add a second observation domain with different feature scales.
- [ ] Test noisy, shifted, and unseen combinations.
- [ ] Add a representation collapse detector.
- [ ] Compare online prototypes with at least one incremental dimensionality-reduction or predictive representation method.
- [ ] Measure sample efficiency and CPU/RAM.

Acceptance: learned representations provide measurable benefit beyond memorising training examples and transfer to at least one held-out task.

### M5 — Relational knowledge and reasoning

- [ ] Add evidence-backed relations between concepts.
- [ ] Distinguish observed relations, hypotheses, and validated rules.
- [ ] Implement a small bounded inference/search engine.
- [ ] Require evidence references for conclusions.
- [ ] Test compositional generalisation on unseen combinations.

Acceptance: the system solves a held-out problem by reusing learned concepts/relations, and can expose the evidence and reasoning path.

### M6 — Goals, planning, and action feedback

- [ ] Add goal and constraint contracts.
- [ ] Generate bounded candidate plans from the world model.
- [ ] Compare expected outcomes, uncertainty, cost, and risk.
- [ ] Execute only within explicit authorisation boundaries.
- [ ] Learn from observed action outcomes.

Acceptance: complete a safe, repeatable goal-to-plan-to-observation-to-learning cycle.

### M7 — Self-monitoring and controlled improvement

- [ ] Track capability, uncertainty, resource use, and regressions.
- [ ] Detect when more evidence is needed.
- [ ] Version models and learned knowledge.
- [ ] Support rollback to a validated state.
- [ ] Test continual learning, retention, and drift.

Acceptance: improvement is measurable and reversible; no self-modification is promoted without tests.

### M8 — Substrate decision

CELL-OS is considered only after M4 or later demonstrates a measurable workload bottleneck that a specialised substrate could address.

Acceptance: a CPU software baseline exists, the proposed CELL-OS benefit is quantified, and a fair comparison can be designed. No cell allocation is assumed in advance.

## 4. Initial code layout

    brain-os-v1/
      README.md
      package.json
      docs/
        INTELLIGENCE_MODEL.md
        IMPLEMENTATION_PLAN.md
      src/
        brain.mjs
        demo.mjs
      test/
        brain.test.mjs

Keep the first implementation small. Add modules only when a responsibility has a stable contract and an end-to-end test.

## 5. Technology constraints

- Node.js 22.13+.
- JavaScript ES modules.
- Node built-in SQLite API; no external runtime dependencies in the first slice.
- CPU-first, local execution.
- SQLite is the initial authoritative persistence layer.
- No LLM/Qwen in the intelligence core.
- No CELL-OS dependency.
- No network requirement for the demo or tests.

## 6. Test and evidence policy

For every milestone:
- use deterministic datasets where possible;
- separate training and held-out evaluation;
- include a simple baseline;
- report sample count, metric, runtime, and memory where practical;
- retain machine-readable result files when experiment size justifies them;
- do not change a frozen test after seeing held-out results without creating a new version;
- update the milestone status only after evidence exists.

The first implementation has automated unit tests, but local execution and target-machine validation are still pending. Do not mark those gates complete until they are actually run.

## 7. Immediate next actions

1. Run npm test under Node.js 22.13 or later.
2. Run the demo against a new SQLite file.
3. Run it again against the same file and confirm learned concepts/transitions persist.
4. Inspect the database summary and confirm predictions are recorded.
5. Add a held-out synthetic evaluation with a declared baseline.
6. Only then extend representation learning or add more architecture.

## 9. Initial CI evidence

- GitHub Actions run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48771947541
- Exact tested commit: d35991218f0776a40abe2db0a85cc76f73dcd5f7
- Environment: Ubuntu runner, Node.js 24, built-in SQLite.
- V1 automated tests: passed.
- V1 end-to-end demo: passed.
- Existing shared-core validation in the same run: passed.
- Target local-machine execution and restart check: still pending; CI success does not replace those checks.

## 8. Completion definition

V1 is not complete when the architecture document is long or the code compiles. The minimum meaningful completion is a reproducible end-to-end system that learns a representation from unlabeled experience, uses it to predict, measures its errors, retains the result in SQLite, survives restart, and demonstrates transfer on held-out experience.
