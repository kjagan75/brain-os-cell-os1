## Current integration status — 2026-12-10 (authoritative)

## E001–E004 evidence reconciliation — 2026-12-18 (latest audit; supersedes stale status notes below)

Audit base: `main` at `65f32eacc8d9873a796dde29204ee2a527796f7b`. This was a read-only source/evidence inspection. No historical experiment was rerun and no claim of fresh reproduction is made. Current main BRAIN-OS CI run [#2454](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50241083908) passed on this exact commit; its jobs validate the current shared core and active milestone, but do not constitute a dedicated rerun of every E001–E004 historical benchmark.

### Evidence-backed status

| Stage | Audit finding | Status |
|---|---|---|
| E001 | Source and tests are present. The baseline uses 100 identical-genome cells; learning and communication are explicitly disabled. E001 test and baseline steps passed in [run #47825769849](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47825769849). | Historical baseline complete; synthetic scope only. |
| E002 / E002.1–E002.18 | Source and tests are present. The historical workflow ran the base simulation plus all E002.1–E002.18 test/benchmark steps successfully in [run #47825769849](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47825769849). The implementation's evolution flag is disabled; do not describe this as evolutionary adaptation. | Historical experiment series complete within its documented controlled scope. |
| E003.1 | [Run #47588950438](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47588950438), artifact 15961802402, source `dc6b30b4cc011279ac8087c1034c17087f28ebc8`. | Accepted within bounded synthetic scope. |
| E003.2 | [Run #47589413020](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47589413020), artifact 15961318492. | Accepted within bounded synthetic scope. |
| E003.3 | [Run #47590017357](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47590017357), artifact 15961943318. | Accepted within bounded synthetic scope. |
| E003.4 | [Run #47591131251](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47591131251), artifact 15962219384, accepted source `e3304f186948996318ca3dfcfd49216f0d17bf2c`. | Accepted within bounded synthetic scope. |
| E003.5 | [Run #47591684288](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47591684288), artifact 15963340672, source `a5df826d829add29732ac67cc68a58ca64d68a08`. | Accepted within bounded synthetic scope. |
| E004.1 | [Run #47592239226](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47592239226), artifact 15963396452, source `2042a5f7521f421007237115ad903c0d70c3daab`; 100/100 records restored and integrity/revision tests passed. | Historical acceptance evidence present. |
| E004.1P | SQLite/WAL validation workflow [#47825770150](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47825770150) completed successfully. The current main CI also passed its dedicated concurrent WAL startup regression. | Implementation integrated; current startup regression passed. |
| E004.1G | Fair-comparison and summary/cache workflow [#47812196616](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47812196616), artifact 16056412105, passed. Backend selection remains explicitly inconclusive; SQLite is the embedded baseline and Neo4j remains an evaluated alternative. | Technical feasibility and cache gate complete; backend choice unresolved. |
| E004.2A | Activation engine merge commit `9d4d9ade5e8c3f4e667db180f6eaf655119d0eef` is in the recorded history and source/tests are present. | Merged; do not conflate activation with knowledge classification. |
| E004.2B | [PR #6](https://github.com/kjagan75/brain-os-cell-os1/pull/6) was merged to `main` on 2026-12-07 as `43163e7dbaf71cc89c953a4a5bd0563b31e0628a`. Its exact-head CI [#47825769590](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47825769590) passed. | Merged and CI-passed; old “review-pending” status is stale. |
| CIV-001 | The plan records an integration test/root regression pass: four knowledge records and two semantic relations restored after restart, four deterministic activation waves to quiescence, and only the validated evidence-backed rule returned. Its prerequisite manifest is a traceability index, not an automated independent verification of remote artifacts. | Historical bounded integration result recorded; not a substitute for E004.3–E004.5 closure. |
| E004.3–E004.5 | Canonical roadmap defines Evidence and Provenance, Retrieval and Updating, and Memory Validation as separate gates. This audit found no evidence that these three formal milestones have been independently closed. | Remain open / not accepted. |

### Corrections and boundaries

- E004.2A is the activation substrate; E004.2B is knowledge classification. Both are distinct and both are present in the merged codebase.
- The E004.2B “PR #6 still needs review and merge” note is obsolete: PR #6 is merged. Its prerequisite manifest now records the current merged state separately from the historical gate status consumed by the original CIV-001 run.
- CIV-001 is a cross-milestone integration exercise. It does not merge E001–E003 algorithms into one learner, does not run a live graph-database transaction, and does not complete the separate E004.3–E004.5 milestones.
- E001–E003 results are historical, bounded synthetic experiments. They do not establish open-ended discovery, real-world transfer, general intelligence or AGI.
- The current green main CI is a shared-core regression signal, not a substitute for rerunning all historical benchmark suites on the current main tree.

### Next audit gates

1. Reconcile E004.3 evidence/provenance, E004.4 retrieval/updating and E004.5 memory validation as separate acceptance gates.
2. Check CIV-001 source/tests and its report against the merged main tree; keep its result labelled historical unless rerun on an exact current commit.
3. Only after the evidence review, propose any required documentation or implementation follow-up. No experiment expansion, E8 start or merge is authorised by this audit.


- **Merged to `main`:** PRs #85–#90 were integrated in dependency order into `brain-os-v0.2-6-execution-authorization-v2`; integration PR [#92](https://github.com/kjagan75/brain-os-cell-os1/pull/92) then merged that complete stack into `main`.
- **Main commit:** `1c815265d9da6866d6eef485a93df53a26a64d42`.
- **Validation:** integration PR CI [#1162](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48548253363) passed its shared-core and execution-authorization jobs. Main push CI [#1163](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48548394297) passed shared-core and active-milestone validation. The durable-ledger and reconciliation jobs were conditionally skipped on the integration/main events; their dedicated tests were covered by the exact-head component PR CI, including PR #90's concurrent WAL startup regression.
- **Governance deferred by owner direction:** [Issue #91](https://github.com/kjagan75/brain-os-cell-os1/issues/91) tracks the missing independent-review process, branch protection/rulesets, required-check enforcement, stale-approval policy and merge-bypass permissions. At integration time, GitHub branch metadata reported `protected: false` for `main` and the integration branch. No independent approval is claimed.
- **Release gate:** the separate [BRAIN-OS Release Validation workflow](https://github.com/kjagan75/brain-os-cell-os1/actions/workflows/release-validation.yml) has not yet been run. It is manually dispatched (or tag-triggered); run it and inspect its retained release evidence before declaring release readiness.
- **Next development planning:** keep E005.3.12 scenario/gate redesign and any held-out evaluation behind explicit design/seed approval. No E005.3 experiment, seed allocation or held-out-data access was performed during this integration. Continue the lightweight end-to-end BRAIN-OS vertical slice; do not resume deferred application-specific work unless requested.
- Older dated status blocks below are historical evidence. This current integration block supersedes statements that PRs #85–#90 remain open/draft/unmerged.


## Active delivery increment — V0.2-7 (2026-12-10)

V0.2-7 adds a durable, one-use execution-approval ledger to the V0.1/V0.2 end-to-end agent slice. It uses the existing E004.1P SQLite dependency rather than introducing a second database. An approval is persisted with task/plan digests, exact step/action scope, expiry, decision and a host-verified reviewer identity attestation. SQLite transactionally changes pending to consumed before any executor invocation; only the matching execution can be finalized with a completion/failure record.

The ledger is deliberately not an authentication system. The host must authenticate the reviewer and provide a verified identity attestation; the host also owns SQLite file protection. `executeDurablyApprovedPlan` consumes the approval before invoking the bounded executor and records the outcome. A consumed approval is never made pending again after restart. A crash after consumption can leave an execution outcome unknown; the approval remains non-replayable. Exactly-once external side effects and crash reconciliation are not claimed. Existing bounded execution remains a process-local capability boundary, not an OS/container sandbox.

Tests use temporary SQLite files and synthetic actions only. No external booking, payment, messaging or inventory system is contacted. CI run [#48484081632](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48484081632) passed on implementation/test head `5581b48496287560da58f9b0755fd21266c11a93` (11/11 dedicated ledger tests plus full shared-core validation); artifact #16371926058 retained to 2027-03-10. PR #85 remains draft/open/unmerged. E005 detector efficacy work remains separately gated and is not run by this increment.

# BRAIN-OS / CELL-OS — Canonical Master Plan

**Version:** 1.1  
**Last reviewed:** 2026-12-09  
**Status:** BRAIN-OS V0.1 end-to-end vertical slice active; E005.3.12 scenario/gate redesign awaits explicit user approval; application-specific and historical experiment reruns deferred  
**Canonical rule:** This document is the long-range product and architecture plan. `docs/EXPERIMENT_ROADMAP.md` tracks experiment evidence and current status; each milestone plan defines its detailed implementation and acceptance gates.

## Current delivery overlay — 2026-12-10

This overlay records the active implementation sequence without changing the E001–E008 experiment identifiers or the model-independent architecture defined below.

- **Delivery approach:** Agile increments with deep engineering within each increment. Deliver a small end-to-end capability, define its contract, test failure cases, run CI, review evidence, and update the roadmap before moving on.
- **V0.1–V0.2 purpose:** build a lightweight end-to-end BRAIN-OS task loop before expanding domain-specific intelligence. The shared core remains authoritative; optional LLM adapters do not own memory, planning truth or validation.
- **Synthetic booking task:** the current demonstration is a local Node.js workflow with synthetic policy/evidence and a local SQLite booking record. The system plans registered capabilities, persists a synthetic booking, verifies persistence and action ordering, and emits a synthetic confirmation only after persistence. No real booking provider, inventory reservation, payment or external message is involved.
- **V0.2-4:** digest-bound human review for structured recovery proposals. Approval authorizes replanning only; execution authorization remains false. PR #82 CI run #48479054887 passed on current head `536b9d11f3cbca6fc12f66ef2db847198ec3cbe3`; PR remains draft/open/unmerged.
- **V0.2-5 complete:** [PR #83](https://github.com/kjagan75/brain-os-cell-os1/pull/83) remains draft/open/unmerged; follow-up CI run [#48480708625](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48480708625) passed on its tracker-updated head. The implementation rechecks exact task/proposal/plan binding, creates a revised plan from validated cognitive evidence and registered capabilities, compares original and revised plans, and never executes or mutates knowledge.
- **V0.2-6 implemented; CI passed:** [PR #84](https://github.com/kjagan75/brain-os-cell-os1/pull/84) is draft/open/unmerged. CI [#48482899864](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48482899864) passed on exact head `d549aeaa9e560aa6bf8741ed3ee52129ce79fed4`, including the dedicated execution-authorization job and full shared-core regression. Artifact #16371337305 retained to 2027-03-10. The implementation binds an explicit human approve/reject decision to the exact task and revised plan; approves every step/action ID; enforces a maximum 15-minute approval window; rechecks binding, time, registry and risk before bounded sequential execution. Replanning approval never authorizes execution. Host authentication and durable one-time approval consumption remain host responsibilities; this module is not an OS/container sandbox.
- **Safety invariant:** human approval to replan never authorizes action execution. Any later consequential execution requires its own separate approval gate.
- **E005 remains separate:** the candidate detector is not accepted; use the prior confirmed detector as fallback. No E005 efficacy benchmark or held-out-data access without explicit design approval and approval of an unused development seed range.
- **Deferred applications:** Thirukkural/language, coding, web research integration and other application-specific validations remain deferred until the shared core vertical slice is complete.


## 1. Mission

Build a general-purpose, adaptive, model-independent intelligence system that can learn from experience, preserve and revise knowledge, reason about unfamiliar problems, plan and act safely, and transfer capability across domains.

BRAIN-OS is a research and engineering programme. No milestone or benchmark result alone establishes AGI, consciousness or human-equivalent understanding.

## 2. Non-negotiable architecture

1. **One shared intelligence core.** Language, coding, research, science, assistants and robotics are applications/capability interfaces over the same cognitive architecture. They must not create private reasoning engines, separate authoritative memories or duplicate knowledge graphs.
2. **Model-independent core.** The system must remain useful with external LLM/foundation-model adapters disabled. Deterministic algorithms, explicit knowledge, evidence, memory, prediction and evaluation remain authoritative.
3. **LLM as optional interface.** An LLM may assist with natural-language parsing, generation or explanation, but cannot invent internal state, claim evidence it did not retrieve, validate itself, or silently write knowledge.
4. **Shared memory and provenance.** Knowledge, evidence, context, confidence, revision history and lineage must be traceable in the shared store.
5. **Evidence before belief promotion.** Uncertain or conflicting information remains unresolved until it passes explicit validation. Independent sources must be distinguished from syndicated copies.
6. **Incremental, falsifiable development.** Every milestone has a research question, controls, held-out tests, metrics, thresholds, raw evidence and documented limitations.
7. **Safe autonomy.** Execution is bounded, permissioned, sandboxed and auditable. Consequential actions require human approval.
8. **Resource-aware design.** Start CPU-first and compact; measure memory, latency, energy and scaling before requiring accelerators or clusters.

## 3. Current architecture baseline

The current repository contains the E001–E004 foundations: adaptive collective experiments; independent learning experiments E003.1–E003.5; persistent knowledge storage; SQLite-backed shared knowledge; graph/activation foundations; typed knowledge classification; integrated cognitive validation; and the Thirukkural application foundation.

Verified current project state for this plan:
- E001–E003 experiments are retained as historical baselines; E003.1–E003.5 are accepted within their documented synthetic limits.
- E004.1 persistence and E004.1P SQLite shared persistence are implemented.
- E004.1G graph adapter and summary/cache evaluation is closed with evidence; SQLite remains the embedded reference baseline, Neo4j remains an evaluated alternative rather than a mandatory runtime dependency.
- E004.2A activation substrate and E004.2B knowledge classification are merged; E004.3–E004.5 remain separate open gates.
- CIV-001 integrated cognitive validation and the Thirukkural application foundation are merged.
- A1.3/A1.4 web research and claim-level evidence work are deferred; neither is an E005 prerequisite. Live Brave-provider verification is not part of the active sprint.
- E005 design and append-only revision ADR are merged via plan-only PR #52. Sprint S1 implementation is open in draft PR #53. Earlier CI runs included legacy/application workflows and are superseded by the consolidated workflow configuration now being added to PR #53; the consolidated BRAIN-OS CI passed on commit `926371449c6ac4e91d0348d940edd7b9b09988ab` (run #48221315871). The latest E005.1 baseline artifact is #16244344611. Runtime E005 learning/revision implementation has not yet been accepted.
- A1.3, A1.4 and A1.5 are deferred. Live web access is optional and is not an E005 prerequisite.
- Thirukkural and other application-specific validations are deferred; their code remains in the repository but they are not current E005 gates.

See [Experiment Roadmap](EXPERIMENT_ROADMAP.md) and [E005 plan](../e005/E005_PLAN.md) for the detailed evidence and current gates.

## 4. Master milestone roadmap

| Milestone | Objective | Core capabilities | Exit evidence | Status |
|---|---|---|---|---|
| E001 | Establish baseline collective | Identical cells, bounded execution, baseline measurement | Reproducible baseline | Complete |
| E002 | Adaptive collective foundations | Local learning, communication, resilience, selective acquisition | E002.1–E002.18 experiment evidence | Complete as historical experiment series |
| E003 | Independent learning | Hypotheses, experiments, prediction, evidence accumulation, adaptation | E003.1–E003.5 accepted benchmark reports | Accepted within bounded synthetic scope |
| E004 | Knowledge retention and cognitive substrate | Persistent shared memory, graph/relations, activation and classification | E004.1/E004.1P/E004.1G/E004.2A/E004.2B and CIV-001 evidence | Core components integrated; E004.3–E004.5 remain open/not accepted |
| E005 | Knowledge improvement | Prediction-error detection, evidence-based contradiction handling, belief revision and calibration | Six-scenario held-out benchmark, append-only revision history, integration evidence | **Active** |
| E006 | Collective intelligence | Selective knowledge sharing, local verification, complementary discovery, conflict reconciliation | Compare isolated, blind-sharing and evidence-gated collaboration | Planned |
| E007 | Autonomous Agent OS | Goal interpretation, decomposition, planning, knowledge-gap analysis, action, observation and adaptation | End-to-end task completion with trace, recovery and human-approval boundaries | Planned |
| E008 | Real-world problem solving | Apply the shared core to unfamiliar practical tasks, initially a sandboxed software migration | Behavior-preserving migration, independent tests, adaptation to changed requirements and transfer | Planned |
| E009 | Predictive and causal world model | Temporal state, causal hypotheses, simulation, counterfactual prediction | Held-out interventions and causal-discrimination tests outperform correlational controls | Provisional post-E008 |
| E010 | Transfer and continual learning | Cross-domain transfer, learning-to-learn, retention without catastrophic forgetting | New-domain sample efficiency and retention/forgetting benchmarks | Provisional post-E008 |
| E011 | Advanced reasoning and planning | Hierarchical planning, decomposition, uncertainty and self-monitoring | Unfamiliar multi-step task suite with cost/risk controls | Provisional post-E008 |
| E012 | Grounded language and multimodal understanding | Language, image, audio and structured perception grounded in shared knowledge | Cross-modal grounding, retrieval provenance and task-transfer tests | Provisional post-E008 |
| E013 | Embodied intelligence | Simulation, perception-action loop and robotics application | Safe simulated tasks, then bounded physical tests with human supervision | Provisional post-E008 |
| E014 | Distributed BRAIN / Intelligence Grid | Multiple autonomous nodes, orchestration, selective sync and failover | Multi-node improvement over single-node baseline under faults and resource costs | Provisional post-E008 |

E009–E014 are strategic planning identifiers, not permission to bypass E005–E008. Their scope and numbering may be refined after real-world validation without renumbering accepted historical experiments.

## 5. Cross-cutting capabilities

These are continuous architectural requirements, not standalone app engines:

- **Memory:** working, episodic, semantic and relational representations, with one shared authoritative knowledge lifecycle.
- **Learning:** acquire, test, retain, revise, generalise and transfer knowledge.
- **Reasoning:** inference, analogy, decomposition, competing hypotheses and counterfactual analysis.
- **Prediction:** make explicit predictions before observations and measure errors/calibration.
- **Research and verification:** discover external sources through replaceable providers; assess source identity, independence, freshness, integrity, relevance and contradiction; cite evidence.
- **Language:** parse and generate language while grounding outputs in shared concepts and evidence.
- **Coding and tool use:** understand code, plan changes, execute in sandbox, test, debug and learn from outcomes.
- **Autonomy:** goal management, planning, action selection, monitoring, recovery and escalation.
- **Safety and governance:** permissions, least privilege, sandboxing, audit, privacy, resource quotas and human approval.
- **Efficiency:** compact CPU-first operation, optional accelerators, measurable energy/latency/RAM and distributed scaling only when justified.

## 6. Applications — demonstrations of the same core

| Application | Demonstration |
|---|---|
| Research assistant | Web discovery, claim-level evidence evaluation, citations and knowledge-gap identification |
| Language intelligence | Tamil–English translation, Thirukkural meaning, layered explanation and context |
| Coding intelligence | Repository understanding, software creation, debugging, refactoring and migration |
| Scientific problem solving | Hypothesis generation, experiment selection, causal testing and evidence revision |
| Personal assistant | Goal/context understanding, memory and permissioned task execution |
| Robotics | Grounded perception, world state, planning and safe action |

Applications may have adapters, task-specific interfaces and evaluation suites. They must use the shared core and must not own a competing authoritative intelligence or memory engine.

## 7. Long-term system shapes

### Quick BRAIN
A compact local profile for mobile/edge devices: offline bounded reasoning, local memory controls, privacy-first operation, resource profiling and optional peer sync. It shares contracts and knowledge semantics with full BRAIN-OS; it need not run an identical binary or model.

### Full BRAIN-OS
A single-machine general-purpose cognitive system with shared memory, learning, reasoning, research and bounded tool execution.

### Cluster / Intelligence Grid
Multiple autonomous BRAIN nodes with capability registry, task graph, scheduler, typed communication, selective knowledge synchronisation and coordinator failover. The master coordinates; it is not the only intelligence. Nodes retain local safety boundaries and may continue safe local work during disconnection. Distributed operation must demonstrate benefit over a single node after network, energy and coordination costs.

## 8. E005 detailed delivery sequence

E005 is the only active experiment:
- S0 design/contract: complete in plan-only PR #52.
- S1 benchmark and baselines: deterministic scenario generator, held-out split, baseline runners, metrics, hand-calculated fixtures and benchmark report.
- S2 revision persistence: same SQLite file, immutable E004 records, append-only events, current-head pointers and atomic transactions.
- S3 shared cognitive loop: prediction error, alternatives, verification selection, shared evidence gate and revision decisions.
- S4 independent held-out evaluation: frozen scenarios/seeds/thresholds, baselines, confidence intervals and error analysis.
- S5 integration/release: restart/reload, ingestion compatibility, active shared-core regression, full CI and release review. Thirukkural and coding-application validation are deferred and are not E005 gates.

E005 acceptance does not prove AGI. It demonstrates measurable, repeatable knowledge improvement in a bounded benchmark while preserving evidence integrity and revision history. See [E005 Plan](../e005/E005_PLAN.md) and [E005.1 Benchmark Plan](../e005/E005_1_BENCHMARK_PLAN.md).

## 9. Engineering and governance workflow

- One active experiment at a time; dependencies are explicit.
- One sprint normally produces one reviewable PR. Split only for a real dependency or review boundary.
- Never merge an implementation PR merely because unit tests pass. Require integration, regression and milestone-specific evidence.
- User approval is required before merging implementation PRs.
- Preserve immutable source commit, config, seeds, raw outputs, environment and summary for every accepted experiment.
- Failed tests are not hidden by changing thresholds after the fact. Freeze acceptance criteria before held-out evaluation.
- Stop after three unsuccessful repair attempts or when a scientific/design decision is required; report the blocker.
- Keep CI consolidated to three workflows: **BRAIN-OS CI**, **BRAIN-OS Release Validation**, and **BRAIN-OS Monitor**. Existing legacy workflow files may be consolidated in a separately reviewed engineering task; do not create a new workflow per experiment.
- No employer-confidential code, production deployment or consequential autonomous action in experiments.

## 10. Definition of meaningful progress

A capability is not considered intelligence merely because an API or feature exists. Progress must show, against a suitable baseline, that BRAIN-OS:
1. learns from new evidence rather than replaying stored answers;
2. predicts outcomes before seeing them;
3. distinguishes signal, noise, contradiction and context;
4. corrects errors without destabilising correct knowledge;
5. transfers useful structure to unfamiliar tasks;
6. plans and acts within explicit safety limits;
7. reports uncertainty and provenance honestly; and
8. improves task quality, sample efficiency or decision utility at measured resource cost.

## 11. Chat-to-repository continuity

The repository is the durable source of truth. At each session boundary, update:
- this master plan only when scope, dependency or strategic sequencing changes;
- `docs/EXPERIMENT_ROADMAP.md` with verified milestone/PR/CI status;
- the active milestone plan and sprint tracker with current branch, PR, commit, tests, blockers and next action;
- evidence reports with immutable run identifiers and artifacts.

In chat, status responses should show the same active milestone, last verified result, open PRs, blockers, and one next action. Never claim that a task is complete, merged or tested without repository evidence.

## 12. Current execution policy (2026-12-09)

- **Active product-development track:** BRAIN-OS V0.1 lightweight end-to-end vertical slice (PRs #73–#77, all draft/open/unmerged unless noted). Continue the approved V0.1 sequence independently of the E005 detector candidate.
- **E005 scientific track:** E005.3.12 scenario/gate redesign is a proposal awaiting explicit user approval; do not execute a new efficacy benchmark, access held-out data or allocate seeds without approval of the frozen protocol and exact fresh development range.
- **Deferred applications:** Thirukkural and coding-application execution/validation are deferred. Their source remains available, but no application workflow is an E005 acceptance gate.
- **Deferred historical work:** standalone E001–E003 and completed E004 experiment workflows are historical evidence. Do not rerun them as part of routine E005 pull-request validation.
- **Deferred optional capabilities:** A1.3, A1.4 and A1.5 remain deferred; no live Brave access or web research dependency in E005.
- **Exactly three automated GitHub Actions workflows:** BRAIN-OS CI, BRAIN-OS Release Validation and BRAIN-OS Monitor. All legacy workflow definitions are retained as manual-only workflows for deliberate historical reruns.
- **BRAIN-OS CI scope:** E005 tests and benchmark plus the shared E004 persistence, activation, classification, CIV and ingestion tests required by the active core. It excludes Thirukkural, coding applications and old standalone experiment suites.
- **Release Validation:** repeat the active shared-core suite and deterministic E005 benchmark, retaining an immutable evidence artifact.
- **Monitor:** read-only hourly status of the latest BRAIN-OS CI and Release Validation runs; it does not edit, rerun, merge or change thresholds.
- A green CI run is necessary but not sufficient for scientific acceptance. S1 still requires artifact review and all pre-registered benchmark-contract checks.


## 13. BRAIN-OS V0.1 — end-to-end vertical slice (2026-12-09)

**Current delivery strategy:** build a lightweight end-to-end, CPU-first vertical slice before deepening individual capabilities. This is the active product-development track and does not renumber or replace E001–E008. The E005 detector candidate remains isolated; use the previously confirmed detector only as a safe fallback behind an interface where needed. Detector-only evaluation must not trigger learning or knowledge revision. No new E005 efficacy benchmark or held-out access without explicit approval of the frozen protocol and exact fresh development range.

**V0.1 increments:**
1. V0.1-1 Goal/task contract — implemented on PR #73; CI passed. Structured goal, constraints, success criteria and provenance.
2. V0.1-2 Cognitive cycle — implemented on PR #74; latest CI passed at run #48411871474. Validates a ready task, retrieves through an injected adapter, separates validated evidence from provisional and excluded knowledge, and leaves completion explicitly unevaluated.
3. V0.1-3 Persistent memory — implemented on PR #74; CI run #48412421840 passed, including restart/retrieval tests. Connects the cognitive cycle to the existing shared E004.1P SQLite store using deterministic lexical retrieval and validates restart persistence. This is not semantic retrieval or a new private memory graph.
4. V0.1-4 Bounded execution — implemented on PR #75; CI run #48413353664 passed. Process-local capability boundary, not a hard OS/container sandbox.
5. V0.1-5 Evaluation and recovery — implemented on PR #76; CI run #48413979932 passed. The domain assessor still requires application-specific validation.
6. V0.1-6 Integrated demonstration — implemented on PR #77; CI run #48476338088 passed. Purpose-built Node.js booking-workflow sample with inspectable trace, evidence-backed persistent knowledge, bounded local actions, verification, uncertainty counts and resource snapshots. The action plan is a deterministic demo fixture, not generated by the cognitive cycle.

**Architecture constraints:** shared model-independent core; optional LLM only as an interface/interpretation adapter; one authoritative E004 knowledge store; explicit evidence/provenance and epistemic status; task/action limits and human approval for consequential actions. No language translation, Thirukkural, coding-app work or humanoid-specific workflow is pulled into the initial vertical slice unless separately re-prioritised.

**Review state:** PR #73 and PR #74 are draft/open/unmerged. Passing CI does not authorize merge. The V0.1-3 adapter is deliberately lexical and bounded (maximum 10,000 rows scanned); semantic matching, relation-aware retrieval, indexing, consolidation and concurrent access hardening remain future increments.


### V0.1-4 update — bounded execution

V0.1-4 is implemented on PR #75 (draft/open; CI run #48413353664 passed). It dispatches only to explicitly registered capability adapters, defaults to dry-run, requires an explicit allowlist for execution, binds consequential-action approval to an exact step ID, executes sequentially, caps plans at 20 actions, caps adapter timeout at 30 seconds, and limits JSON inputs/outputs to 64 KiB. It stops on the first failure or policy denial and never treats execution as proof of goal completion. This is a process-local capability boundary, not an OS/container sandbox; adapters must honour AbortSignal and remain trusted code. Initial demo actions must be local, synthetic and reversible.


### V0.1-5 update — evaluation and recovery

V0.1-5 implementation added to draft PR #76; CI run #48413979932 passed. It evaluates each explicit success criterion through an injected domain assessor, but accepts satisfied/not-satisfied only when the assessor cites existing validated E004 records with source evidence. Missing, provisional or non-existent evidence forces unknown. The task is completed only when every criterion is satisfied; otherwise it emits proposed evidence-collection or plan-revision actions. Recovery is advisory and does not mutate memory or execute actions. The assessor's semantic judgement remains an application-specific capability requiring validation.


### V0.1-6 update — integrated booking demonstration

Implementation is on draft PR #77. CI run #48418686982 passed all shared-core, vertical-slice and E005.1 baseline steps on commit 069821ddc6384aa47817c2131a9d5e25db7751ba. A follow-up commit adds explicit action-plan provenance, unresolved-criterion counts, elapsed time and process-memory snapshots; its CI is pending. The demo composes the cognitive cycle, shared SQLite memory, bounded local action adapters, deterministic post-action verification and evidence-gated task evaluation. It persists a synthetic booking and then a confirmation event, verifies ordering and persistence, writes a verification artifact, and only then adds validated evidence records referencing that artifact. Repeated runs with the same database/booking ID are designed to be idempotent. No real booking provider or external messaging is connected. The plan is a deterministic demo fixture, not generated by the cognitive cycle. Uncertainty counts are not calibrated probabilities; memory snapshots are not peak or isolated per-task measurements. The executor is a process-local capability boundary, not a hard OS/container sandbox. The plan is a deterministic demo fixture, not generated by the cognitive cycle. Uncertainty counts are not calibrated probabilities; memory snapshots are not peak or isolated per-task measurements. The executor is a process-local capability boundary, not a hard OS/container sandbox.



## 14. BRAIN-OS V0.2 — deepen the vertical slice (2026-12-10)

After completing the V0.1 end-to-end demonstration, deepen the core capabilities without creating a separate domain-specific intelligence engine.

### V0.2-1 — Deterministic evidence-grounded planning

Implementation is on draft PR #79; CI run #48476900777 passed on exact head b16065a886828c7c98247d7a6affb2bbec2f89ea, including planner and integrated-demo tests. Artifact #16368252738 retained. The planner consumes a validated task, its cognitive-cycle result, a registered action map and explicit capability declarations. It requires exact one-to-one coverage for every success criterion, checks declared validated-knowledge prerequisites, includes dependencies and orders them with a stable topological sort. Missing/ambiguous mappings, unavailable evidence, unregistered actions, risk mismatch, dependency cycles and bounds fail closed. The booking demo now derives its plan from retrieved evidence and explicit capabilities rather than a hard-coded action list. No LLM is used; capability discovery, learning and autonomous repair remain future work. The planner does not execute actions or claim completion.

**Next after V0.2-1:** independently review plan quality and failure handling, then improve evaluation/recovery to compare planned outcomes with observed outcomes. Keep semantic retrieval, web research, coding applications and language tasks deferred until the shared planning/evaluation loop is stronger.



## 15. BRAIN-OS V0.2-2 — plan/execution reconciliation (2026-12-10)

Implementation is on draft PR #80; CI run #48477636366 passed on exact head 87ab0384184978b26e2369c239227833836ca1a3, including evaluator and integrated-demo tests. Artifact #16369210925 retained. The evaluator receives the exact plan used by the bounded executor and reconciles planned steps, action IDs, completion statuses and dependency order. Missing, duplicate, unexpected or mismatched results fail closed. A criterion cannot be marked satisfied when it has no plan coverage or its mapped actions/dependencies did not complete. Unrelated criteria can retain their own supported status, but any incomplete planned action blocks overall task completion. Recovery proposals identify related capabilities but do not automatically retry, mutate memory or execute actions. This closes the gap between a successful-looking evidence record and the actual action trace.



## 16. BRAIN-OS V0.2-3 — structured, approval-gated recovery (2026-12-10)

Implementation is on draft PR #81; latest CI run #48478075440 passed on exact head be83d262733e296f5d6e19fcbeb599c91425fbe2, including evaluator, integrated-demo and E005.1 baseline checks. Artifact #16369462419 retained. Evaluation now emits typed recovery proposals: repair execution, collect evidence, or revise the plan. Each proposal identifies its cause and affected criteria/actions, requires human approval and is explicitly non-auto-executable. The evaluator does not retry, mutate knowledge or run recovery actions. This makes the failure-to-recovery handoff machine-readable while preserving the human safety boundary.


## 17. BRAIN-OS V0.2-4 — recovery review and approval gate

Next increment: add an explicit, deterministic human-review decision contract for V0.2-3 recovery proposals. A review must bind to the exact task, proposal and plan revision and identify the reviewer and review time. Approved proposals may proceed only to a separately validated replanning step; approval is not execution permission. Rejected, stale, mismatched or unreviewed proposals cannot change the plan or run actions. The review decision is auditable, and no automatic retry, memory mutation or external action is introduced. Implementation will be a separate draft PR with focused tests and full BRAIN-OS CI.


### V0.2-4 implementation update

Draft PR #82 adds `createRecoveryReviewBinding` and `reviewRecoveryProposal`. SHA-256 digests bind the review to the normalized task, pending proposal and exact versioned plan. Decisions are `approve`, `reject` or `request_revision`; results distinguish approved-for-replanning, rejected, needs-revision and stale. The output explicitly sets `executionAuthorized=false`. Reviewer identity is supplied by the host application; this module does not authenticate users or persist the review ledger. Tests cover valid approval, rejection, revision, stale task/plan/proposal changes, malformed bindings, duplicate review IDs and immutability. PR #82 is draft; CI run #48478956540 passed on exact head f571db7c9792b64566c9b4cbc90686c593d89699. Artifact #16369595650 retained.
