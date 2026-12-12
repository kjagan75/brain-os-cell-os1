# BRAIN-OS Core Learning Model — Authoritative Agile Plan

**Last updated:** 2026-12-12  
**Current experiment branch:** `brain-os-core-learning-model-v0-1-3`  
**Current increment:** v0.1.3 solver reliability — design review complete; implementation of the next solver strategy is awaiting explicit approval.  
**Execution status:** calibration NOT run; confirmatory evaluation NOT run; no experiment code merged or integrated.

## 1. Product and scientific objective

Build a low-cost, low-resource, domain-neutral learning system that can:

1. learn from observations and actions;
2. form useful internal representations from experience;
3. discover and revise relationships;
4. predict outcomes and measure prediction error;
5. retain knowledge across restart;
6. transfer learned relationships to genuinely unfamiliar combinations and tasks;
7. improve without a pretrained LLM supplying the answer in the core learning loop.

The central scientific question remains: **can the system construct useful internal representations from experience, rather than only select from a feature grammar supplied by its designers?**

A passing software test proves implementation correctness, not autonomous representation discovery or AGI.

## 2. Architecture direction

Reuse existing BRAIN-OS components; do not build parallel subsystems.

| Layer | Intended responsibility | Current position |
|---|---|---|
| Experience interface | Observe state, action, outcome and feedback | Existing task/observation contracts |
| Learning core | Learn representations and predictive relationships | CLM experimental; fixed feature grammar |
| Prediction/error | Predict, compare outcome, update from error | Narrow synthetic evidence |
| Persistent knowledge | Save learned state, provenance and relationships | SQLite/E004 components exist; CLM adapter integration pending |
| Cognitive cycle | Retrieve, reason, plan, act, verify and recover | Existing V0.3 components and tests |
| Language interface | Optional input/output and knowledge acquisition | Qwen remains outside core learning loop |
| Transfer and abstraction | Reuse learned knowledge in unfamiliar domains | Not yet demonstrated |

EHN-1 remains frozen and separate. EHN-3 remains an independent research track. Do not combine EHN and CLM until there is evidence and a clear interface reason.

## 3. Evidence baseline — preserve without overclaiming

- The earlier CLM v0.1 benchmark showed held-out improvement over linear and control models within a designer-supplied 64-feature grammar. It did not demonstrate autonomous representation invention.
- v0.1.1 improved prediction and null-world behaviour but failed its compactness gate: selected feature count saturated at 16.
- v0.1.2 implemented Candidate A (conditional forward selection) and Candidate B (elastic-net sparse readout), with development correctness and persistence tests. Its one-shot calibration attempt failed because an elastic-net fit did not converge. The v0.1.2 calibration claim remains consumed; do not retry or remove its marker.
- v0.1.3 added KKT-based convergence checks, warm-started alpha paths, diagnostics, fresh protocol partitions and separate execution workflows. Unit tests passed, but the development alpha-path sweep still failed at seed 5001, pure Lasso, alpha index 14/20, after 20,000 sweeps (KKT residual approximately 3.17e-7 versus the frozen 1e-7 limit).
- Latest known workflow #48989825928: shared-core validation passed; CLM development alpha-path validation failed. Unit tests passed before the path failure.
- v0.1.3 protocol revision 1 remains frozen: coefficient-change tolerance 1e-7, KKT tolerance 1e-7, maximum 20,000 sweeps, zero-coefficient epsilon 1e-10.
- No v0.1.3 calibration seeds 5101–5120 or confirmatory seeds 6001–6020 / 7001–7020 have been generated.

Historical protocols, failure reports and result documents remain preserved. They are evidence records, not the current execution instructions.

## 4. Current increment — v0.1.3 solver reliability

Design review: [CLM v0.1.3 Solver Design Review](CLM-V0.1.3-SOLVER-DESIGN-REVIEW.md).

### Design decision

- Primary candidate: active-set cyclic coordinate descent with periodic full KKT scans and repair.
- Independent correctness reference: OSQP convex-QP formulation of the exact same elastic-net objective, same development observations and same training-only scaling.
- Coordinate-order experiment: compare cyclic active-set updates with largest-current-KKT-violation-first as a development-only ablation.
- Defer safe screening. Do not use heuristic strong rules to discard predictors. Revisit Gap Safe only after deriving and validating the correct dual certificate for the exact elastic-net objective and only if profiling justifies it.
- Retain the objective, feature grammar, scaling, alpha/rho grid, seed partitions and frozen tolerances. Do not loosen tolerances, add hidden ridge regularisation, skip failed configurations or tune against held-out data.

### Agile work items

| Order | Work item | Exit condition | Status |
|---|---|---|---|
| 1 | Review and approve solver design | Mathematical formulation and comparison criteria accepted | **Approved** |
| 2 | Implement OSQP reference fixture and active-set solver with full KKT repair | Reference agrees in objective/predictions; SQLite persistence and full KKT checks pass | **Implemented; unit tests pass; solver gate failed** |
| 3 | Validate exact development seed 5001 | Difficult pure-Lasso fit converges within frozen limits and agrees with reference | **Failed: cyclic KKT 3.1713e-7; greedy KKT 1.6208e-6** |
| 4 | Run development alpha paths for seeds 5001–5010 | All required paths complete deterministically; tests and CI pass | **Blocked; do not run beyond failed seed-5001 gate** |
| 5 | Compare greedy coordinate order | Retain only if measured total runtime improves without loss of optimality | **Tested; worse convergence; reject as primary** |
| 6 | Review development evidence and request calibration approval | No unresolved numerical failures; design/protocol unchanged or separately reviewed | Pending |

**Immediate next action:** review an accelerated solver (e.g. proximal-gradient/FISTA) against the same frozen objective and OSQP oracle. This is a new mathematical design decision; do not implement it until separately approved. Do not run calibration.

## 5. Frozen v0.1.3 validation boundaries

| Partition | Seeds | Allowed use |
|---|---:|---|
| Development | 5001–5010 | Solver fixtures, debugging and development validation |
| Calibration | 5101–5120 | Configuration selection only after separate authorisation |
| Confirmatory interaction | 6001–6020 | One frozen evaluation after calibration review and separate authorisation |
| Confirmatory null | 7001–7020 | One frozen null evaluation after calibration review and separate authorisation |

The failed v0.1.2 calibration seeds 2101–2120 are permanently excluded from v0.1.3 calibration. Do not reuse the v0.1.2 one-shot marker or output. The v0.1.3 calibration and confirmatory workflows have separate one-shot guards and require separate approvals.

Calibration procedure and acceptance gates are in [CLM v0.1.3 Validation Protocol](CLM-VALIDATION-PROTOCOL-V0.1.3.md). The frozen protocol does not itself authorise execution.

## 6. After solver validation — short vertical increments

### Increment A — Calibration and scientific decision
- Run calibration seeds 5101–5120 once, only after explicit approval.
- Review per-seed convergence, selected configurations, feature counts, stability and freeze metadata.
- Obtain separate approval before confirmatory evaluation.
- Run confirmatory interaction/null partitions once.
- Decide pass, partial pass or fail against the pre-registered gates. Do not tune against confirmatory results.

### Increment B — One integrated learning vertical slice
After a candidate is scientifically acceptable:
- Connect the learner through explicit adapters to the existing SQLite/E004 knowledge store and cognitive cycle.
- Preserve provenance, authorization, evaluator and recovery boundaries.
- Demonstrate observe → learn relationship → predict → receive outcome/error → update → persist → restart → transfer to an unfamiliar combination.
- Keep the core learning loop independent of Qwen/LLM answers.

### Increment C — Representation discovery beyond the fixed grammar
Only after the vertical slice works:
- Define a new mathematical hypothesis for learning internal representations from experience.
- Measure whether representations are discovered rather than supplied.
- Test false associations, abstraction, retention, changed-environment adaptation and transfer.
- Compare against fixed-grammar CLM and simple baselines.
- Introduce new model structures only when an experiment demonstrates a measurable benefit.

### Increment D — Real-world knowledge task
Use the planned Thirukkural Tamil-to-English example as an integrated knowledge/retrieval/reasoning task, not as a separate translation engine. Keep source knowledge, explanations, provenance and held-out evaluation visible. Do not use it to claim general language understanding without appropriate tests.

## 7. Definition of done for every agile increment

Every increment must produce:
- one small code/document change set;
- a runnable command or workflow;
- a focused test and recorded output;
- clear distinction between unit-test success and scientific evidence;
- resource measurements where relevant;
- updated status and this plan;
- explicit statement of what was not run or not authorised.

Do not spend multiple increments polishing plans. Once the design is approved, implement the smallest end-to-end change and test it.

## 8. Repository hygiene and governance

- Preserve all historical code, plans, protocols and results.
- Keep experiment changes isolated from `main`; no PR, merge, promotion or integration without explicit approval.
- The current v0.1.3 branch is highly divergent from `main` (latest comparison: 566 commits ahead, 11 behind, 222 changed files). Do not merge this branch wholesale. Before integration, create a clean branch from current `main` and selectively port only approved CLM files and tests, then validate.
- The execution-only mobile dispatch workflows already installed on `main` are separate from experiment implementation. Do not alter them unless required and separately reviewed.
- Keep EHN-1 unchanged and do not touch any held-out or confirmatory data before authorisation.
- Technical CI success is not scientific acceptance.


### Solver increment decision (2026-12-12)

The active-set/OSQP implementation is complete as an isolated experiment, but the solver acceptance gate is not met. The independent OSQP reference and all 82 unit/persistence/reference tests pass; the active-set coordinate solver still fails the seed-5001 pure-Lasso convergence limit. Cyclic ordering is closer to the required KKT tolerance than largest-violation-first. Stop here rather than loosening tolerances or extending the iteration budget. The next agile work item is a mathematical review of an accelerated proximal-gradient/FISTA candidate with full KKT verification and OSQP comparison. It requires separate approval before implementation. Calibration and confirmatory partitions remain untouched.


## 9. Two parallel tracks: solver reliability and end-to-end learning

### Track 1 — CLM solver reliability
- FISTA mathematical design review: [CLM v0.1.3 FISTA Solver Design Review](CLM-V0.1.3-FISTA-SOLVER-DESIGN-REVIEW.md).
- Preserve the exact elastic-net objective, feature grammar, train-only scaling, frozen tolerances and seed partitions.
- First gate is the exact seed-5001 pure-Lasso case against the existing OSQP test oracle.
- Do not run calibration until the development path for seeds 5001–5010 passes and results are reviewed.
- Implementation requires separate approval; this design document does not authorise code or execution.

### Track 2 — End-to-end learning proof
- Implemented and validated: [BRAIN-OS End-to-End Key/Lock Transfer Benchmark](BRAIN-OS-END-TO-END-KEY-LOCK-BENCHMARK.md); results: [Key/Lock E2E Results](BRAIN-OS-KEY-LOCK-E2E-RESULTS.md).
- Use a deterministic numeric key/lock environment, not full chess, for the first integrated test. It exercises observe, predict, action, outcome, prediction error, update, SQLite persistence, restart and held-out transfer with low implementation overhead.
- This is a separate integration workstream and can validate the existing learning/memory pipeline without waiting for the FISTA scientific acceptance gate, provided the benchmark labels the learner version and its known limitations.
- Result: frozen CLM v0.1.1 selected one nonlinear sensor-pair feature; held-out MAE was approximately 5.21e-7 and policy accuracy was 4/4. SQLite predictions were recovered exactly after restart. This is an integration/transfer demonstration, not CLM v0.1.3 acceptance and not AGI evidence.
- Keep semantic identity labels and the hidden matching rule in the evaluator, not in the learner. Report the fixed feature grammar limitation.
- Full chess is deferred to a later small endgame benchmark because legal move generation, search and sparse rewards would confound the first learning test.

### Agile order from here
1. Approve FISTA implementation separately; implement and validate only seed 5001 against OSQP.
2. In parallel, approve and implement the Key/Lock environment adapter and lifecycle smoke test using an explicitly identified existing learner version.
3. Prove save/restart/transfer with held-out pairings and controls; publish a short result.
4. Only after solver development gates pass, seek separate calibration approval.
5. After the first vertical slice works, add sensor-permutation transfer, then a constrained chess endgame task.
