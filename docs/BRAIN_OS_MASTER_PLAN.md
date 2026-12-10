## V0.3.7 task-engine continuity audit — 2026-12-10

The audit is recorded in [V0.3.7 task-engine continuity audit](../brain-os/runtime/V0.3.7-TASK-ENGINE-CONTINUITY-AUDIT.md). The task engine is not missing: goal intake, cognitive retrieval, deterministic capability planning, evaluation, recovery, bounded execution, approval and learning-ingestion components already exist. The gap is a verified end-to-end composition path connecting the V0.3 cognitive plan-only engine to the existing separately governed execution/evaluation/recovery/learning components. General candidate generation, multi-alternative utility/risk selection, unconstrained goal decomposition and resource scheduling are not implemented as general task-engine capabilities. Preserve existing modules; do not rebuild them. E007 should be treated as **foundations implemented; full autonomous task loop and general candidate search incomplete**. V0.3.7 is the audit; the next implementation should be a thin integration layer with all existing approval and evidence gates preserved.

# AUTHORITATIVE BRAIN-OS / CELL-OS PLAN UPDATE — 2026-12-10

This update supersedes older active-delivery snapshots below where they conflict. It does not delete, renumber or replace the E001–E008 programme, existing task engine, storage, activation, memory, learning or execution components.

## Product objective and architecture

BRAIN-OS is the unified, application-neutral cognitive operating system: perceive inputs, manage goals/tasks, retrieve and maintain knowledge, reason, generate and select candidate solutions, plan, act within controls, observe outcomes, learn and transfer capability.

CELL-OS is the distributed cellular computational substrate intended to host/scale BRAIN-OS capabilities across compute, memory, communication and control cells. The initial 100-cell research topology remains a design baseline (40 compute, 25 memory, 20 communication, 10 control, 5 reserve), not a proven optimal biological model or a requirement for the current CPU-first software prototype.

The core remains model-independent and CPU-first. LLMs are optional language/interpretation adapters; they are not the source of truth, memory, task selection, reasoning or validation. The same shared core must support software agents, assistants, science and robotics rather than separate domain-specific brains.

## Existing components — preserve and extend, do not recreate

| Layer | Existing implementation / evidence | Current interpretation |
|---|---|---|
| Experiment foundations | E001; E002.1–E002.18 | Completed historical research baselines; preserve evidence and reusable primitives |
| Independent learning | E003.1–E003.5 | Accepted within documented synthetic scope; not proof of broad generalisation |
| Persistent knowledge | E004.1 and E004.1P SQLite | Existing authoritative durable store; revisions, relations, transactions, WAL, integrity and restart persistence |
| Graph / abstraction | E004.1G | SQLite remains embedded reference; Neo4j evaluated alternative; graph adapter, abstraction-summary/cache and evaluation evidence retained |
| Activation | E004.2A | Merged deterministic neuron/synapse activation substrate with bounded synchronous waves, excitation/inhibition and decay |
| Knowledge semantics | E004.2B | Merged typed knowledge classification, provenance, confidence, relations and associative retrieval; distinct from activation state |
| Integrated validation | CIV-001 and shared-core tests | Existing cross-component validation foundation |
| Task lifecycle | `goal-task.mjs`, `cognitive-engine.mjs`, `cognitive-cycle.mjs` | Goal/task envelope, explicit success criteria, retrieval, evidence assessment and cognitive orchestration |
| Task planning and selection | `deterministic-planner.mjs`, registered capability/action catalogue | Existing deterministic capability mapping: exact criterion coverage, prerequisite checks, dependency closure and stable topological ordering; do not replace with a new planner |
| Task evaluation | `task-evaluator.mjs`, `cognitive-result.mjs` | Reconciles planned steps with observed execution and evidence; completion is evidence-gated |
| Recovery / replanning | `recovery-to-replanning.mjs` and recovery review contracts | Typed proposals and human review; replanning approval is separate from execution approval |
| Bounded execution | `bounded-executor.mjs` | Registered local capabilities, bounded sequential execution; process-local boundary, not an OS/container sandbox |
| Durable execution governance | V0.2-9.1 approval ledger and V0.2-9.2 crash recovery | One-use approval, replay protection, durable reconciliation; host authentication/evidence verification remain host responsibilities |
| Cognitive memory integration | V0.3.1–V0.3.6, PRs #96–#101 | Cognitive engine/result, connected memory, consolidation, memory-guided reasoning and general reasoning demonstration |
| Learning ingestion | `brain-os/learning/ingestion.mjs` | Existing ingestion contract and tests; does not yet equal a complete continual-learning engine |
| Evaluation | E005 and shared CI | Scientific knowledge-improvement track; retain separate experiment approval and held-out-data safeguards |

**Task engine clarification:** task creation, task validation, cognitive orchestration, deterministic capability selection/planning, plan-vs-execution evaluation, recovery/replanning, bounded execution and durable approval are already part of the repository. They are foundational components, not future roadmap placeholders. The current planner selects among explicitly registered capabilities using declared mappings and constraints. A broader autonomous candidate-generation/candidate-selection/executive loop remains a distinct capability to verify against the earlier E001 design and implement only where a genuine gap exists; do not claim it is already fully delivered or recreate the existing planner under another name.

## Canonical programme sequence — retain original identifiers

| Milestone | Objective | Current status |
|---|---|---|
| E001 | Independent baseline / collective foundations | Historical baseline complete |
| E002 | Adaptive collective / intelligent cell experiments | E002.1–E002.18 completed as historical evidence |
| E003 | Independent learning and hypothesis-driven adaptation | E003.1–E003.5 accepted within documented synthetic limits |
| E004 | Persistent knowledge, graph, activation and classification substrate | Core foundations integrated; SQLite reference, graph/abstraction, E004.2A and E004.2B retained |
| E005 | Knowledge improvement, prediction-error detection and evidence-based revision | Active scientific workstream; do not run new E005.3 experiments, allocate seeds or access held-out data without explicit protocol and seed approval |
| E006 | Collective intelligence and evidence-gated knowledge sharing | Planned |
| E007 | Autonomous Agent OS / complete task engine | Existing V0.1–V0.2 task-loop components are foundations; broader autonomous candidate generation, selection, executive control, observation and adaptation remain to be integrated and evaluated against this milestone |
| E008 | Real-world problem solving and transfer | Planned; cross-domain practical validation with safe execution |
| E009–E014 | Causal world model, continual transfer, advanced reasoning, grounded multimodal, embodied and distributed intelligence grid | Provisional strategic workstreams after E008; do not bypass E005–E008 |

V0.x is the integrated product-delivery track across these foundations; it does not replace or renumber E001–E008.

## Current integrated delivery status

- V0.2-9.1 booking approval integration: PR #94, draft/unmerged.
- V0.2-9.2 booking crash recovery: PR #95, draft/unmerged.
- V0.3.1 cognitive engine: PR #96, draft/unmerged; exact-head CI passed.
- V0.3.2 cognitive result contract: PR #97, draft/unmerged; validation recorded in its milestone handover.
- V0.3.3 connected memory: PR #98, draft/unmerged; exact-head CI passed.
- V0.3.4 memory consolidation/relevance: PR #99, draft/unmerged; exact-head CI passed.
- V0.3.5 memory-guided reasoning: PR #100, draft/unmerged; final exact-head push CI #48598236138 and PR CI #48598245265 passed.
- V0.3.6 general reasoning demonstration: PR #101, draft/unmerged, head `f8ad84bdb21429a40fadc69aafe345c8faf80ce2`; push CI [#48600062694](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48600062694) and PR CI [#48600076018](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48600076018) passed.
- The V0.3 branch is stacked; do not merge or approve any PR without explicit user authorisation. PR #92's earlier integration of PRs #85–#90 into main is a separate historical integration.
- Booking-specific feature development is no longer the main product direction. Booking remains a regression/example for task execution, approval, replay protection and recovery.

## Integrated development strategy and next work

Do not create a reasoning-only roadmap that loses storage, activation, task selection, planning, execution, learning or CELL-OS. Each increment must integrate with the shared architecture and update this master plan, experiment roadmap and handover together.

1. Reconcile the task engine end to end: goal/task intake → task decomposition → candidate capability/solution generation → constraint/evidence filtering → selection/planning → execution approval → bounded execution → observation/evaluation → recovery or learning. Reuse existing modules; identify exact missing links before implementation.
2. Continue V0.3 reasoning improvements as one capability of that integrated loop: structured inference, derivation traces, uncertainty and causal reasoning.
3. Continue E005 only under its existing scientific governance; connect accepted learning/revision to the same E004 store.
4. Deepen memory types and consolidation using the existing SQLite/graph foundation rather than adding a second authoritative store.
5. Advance E006–E008 in canonical order, with cross-domain and real-world evaluation.
6. Develop CELL-OS as a separate but integrated substrate workstream: cell identity/state, compute, memory, communication, control, coordination, adaptive topology, fault tolerance and measured resource scaling. Reuse the initial 100-cell topology as an experimental starting point.
7. Only then expand provisional E009–E014 workstreams, with measurable evidence.

Every increment: inspect existing code first; define acceptance criteria; implement a small integrated slice; test positive, negative and regression paths; validate exact commit; update all trackers. Preserve evidence/provenance, explicit epistemic states, bounded resource use, approval gates and held-out-data restrictions.

## Status reporting contract

Every status report must include: (1) canonical E001–E008 position, (2) V0.x product increment and PR/branch/head, (3) storage/graph/activation/memory status, (4) task engine including selection/planning/evaluation/execution status, (5) learning/evaluation status, (6) CELL-OS status, (7) exact CI evidence and blockers, and (8) one next action. Do not mark planned or conceptual components as implemented. Do not omit existing components simply because the current sprint is focused elsewhere.

---

## Current integration status — 2026-12-10 (authoritative)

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
- E004.2A activation substrate and E004.2B knowledge classification are merged.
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
| E004 | Knowledge retention and cognitive substrate | Persistent shared memory, graph/relations, activation, classification, provenance and retrieval | E004.1/E004.1P/E004.1G/E004.2A/E004.2B and CIV-001 evidence | Foundation integrated; revision lifecycle is E005 |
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
