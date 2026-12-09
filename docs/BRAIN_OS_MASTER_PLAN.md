# BRAIN-OS / CELL-OS — Canonical Master Plan

**Version:** 1.1  
**Last reviewed:** 2026-12-09  
**Status:** E005 detector candidate under independent design review; new priority is the BRAIN-OS v0.1 end-to-end vertical slice (strategy recorded 2026-12-09)
**Canonical rule:** This document is the long-range product and architecture plan. `docs/EXPERIMENT_ROADMAP.md` tracks experiment evidence and current status; each milestone plan defines its detailed implementation and acceptance gates.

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

- **Only active milestone:** E005.1 benchmark foundation on PR #53. Do not start E005.2 until E005.1 is accepted.
- **Deferred applications:** Thirukkural and coding-application execution/validation are deferred. Their source remains available, but no application workflow is an E005 acceptance gate.
- **Deferred historical work:** standalone E001–E003 and completed E004 experiment workflows are historical evidence. Do not rerun them as part of routine E005 pull-request validation.
- **Deferred optional capabilities:** A1.3, A1.4 and A1.5 remain deferred; no live Brave access or web research dependency in E005.
- **Exactly three automated GitHub Actions workflows:** BRAIN-OS CI, BRAIN-OS Release Validation and BRAIN-OS Monitor. All legacy workflow definitions are retained as manual-only workflows for deliberate historical reruns.
- **BRAIN-OS CI scope:** E005 tests and benchmark plus the shared E004 persistence, activation, classification, CIV and ingestion tests required by the active core. It excludes Thirukkural, coding applications and old standalone experiment suites.
- **Release Validation:** repeat the active shared-core suite and deterministic E005 benchmark, retaining an immutable evidence artifact.
- **Monitor:** read-only hourly status of the latest BRAIN-OS CI and Release Validation runs; it does not edit, rerun, merge or change thresholds.
- A green CI run is necessary but not sufficient for scientific acceptance. S1 still requires artifact review and all pre-registered benchmark-contract checks.

---

## 13. Authoritative execution update — 2026-12-09

This section supersedes stale execution statements in earlier sections where they conflict. The mission, shared-core architecture, E001–E014 strategic sequence, application neutrality, Quick BRAIN and Intelligence Grid target remain unchanged.

### Current verified milestone state

- **E001–E003:** historical experiment foundations retained; accepted results remain bounded by their documented synthetic environments.
- **E004:** shared persistence, SQLite reference store, graph/activation foundations, typed knowledge classification and CIV-001 integration are established. SQLite remains the embedded reference; Neo4j is not a mandatory runtime dependency.
- **E005.1:** benchmark foundation accepted and merged (PR #53).
- **E005.2:** append-only revision persistence accepted and merged (PR #54); uses the existing SQLite knowledge store.
- **E005.3:** shared cognitive learning implementation and corrective work remain draft/unmerged (PRs #55, #57, #58). The one-shot E005.4 held-out acceptance failed and is immutable; do not describe E005 as accepted.
- **E005.3.4:** active development increment on PR #59, branch `e005-3-sequential-drift-challenge`. The 54000–54099 development benchmark completed with `overallPass=false`: nine first-revision regressions on return-to-baseline and excessive false detector challenges in stationary/transient scenarios. Root cause was stale contradictory evidence in a confirmation window. The learning gate now requires the latest two observations to support a first revision; later reversals retain three complete windows plus a latest-two recency check. Detector alerts remain challenge-only. BRAIN-OS CI run [48340741159](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48340741159) passed on exact head `efeb2eb0bf04632dcb3fe3c584e64ca8678c7077`: shared-core 54/54, detector 7/7, preflight and fixture smoke/report validation passed. Full benchmark was skipped.
- **Next:** identify and verify a genuinely fresh development-only seed range, then obtain explicit approval before one new paired benchmark. Review per-scenario regressions and false challenges before any further tuning. PR #59 remains draft/open/unmerged.
- **Acceptance safety:** E005 is not accepted. Seed ranges 30000–30019, 40000–40099, 50000–50099, 51000–51099, 52000–52099, 53000–53099 and 54000–54099 are closed and must never be reused. No held-out rerun is authorized.
- **E006–E008:** remain planned and blocked by E005 completion/review. Do not start E006 while E005 is unaccepted.
- **Deferred:** Thirukkural, language/application validation, coding application work, A1.3/A1.4/A1.5 and historical experiment reruns remain deferred and are not E005 gates.

### Current operating rules

- One active experiment at a time: E005.3.4.
- Keep PR #59 draft until integration and fresh development evidence are reviewed. No merge is implied by a green unit/CI run.
- Keep the three-workflow policy: BRAIN-OS CI, BRAIN-OS Release Validation and BRAIN-OS Monitor.
- CI green means code checks passed; it does not mean benchmark efficacy or milestone acceptance passed.
- Preserve the original E005.4 failure, raw evidence, manifest and closed seeds unchanged.
- The repository master plan, experiment roadmap and E005 plan must agree on active milestone, PR, commit, test result, blockers and next action.



## 14. Authoritative strategy update — 2026-12-09: BRAIN-OS v0.1 end-to-end first

This section supersedes earlier execution-priority statements in this document where they conflict. It does not erase historical evidence, renumber E001–E008, declare E005 accepted, or authorise held-out access.

### Delivery strategy

Change the immediate delivery strategy from depth-first component refinement to **breadth-first end-to-end integration**:

1. Close only the minimum E005 detector design/evidence work required to choose a safe implementation for the prototype.
2. Build a lightweight, real, connected BRAIN-OS vertical slice across the shared cognitive architecture.
3. Demonstrate one complete goal-to-result cycle on a purpose-built, non-confidential Node.js application.
4. Improve individual capabilities incrementally after the complete cycle is working.

The first integrated release target is **BRAIN-OS v0.1**: a CPU-first, standard-computer prototype that can receive a goal, structure the task, reason over evidence, retrieve and persist knowledge, perform a bounded action, evaluate the outcome, learn from justified feedback, and explain its result with provenance and uncertainty.

### E005 containment and minimum closure

- E005.3.10 configured gates passed on development seeds 59000–59019, but the independent E005.3.11 audit found a mislabeled near-boundary scenario, unscored recovery behaviour, a moderate-shift latency regression and limitations in the original validator.
- The current detector candidate is **not approved for integration**. Keep it isolated.
- E005.3.12: correct the scenario contract; define recovery/reversal scoring; propose a defensible, pre-registered moderate-shift latency/non-inferiority rule; strengthen independent evidence validation.
- E005.3.13: only after design review, propose a genuinely fresh development-only range and frozen protocol. User approval is required before execution. No held-out data access.
- E005.3.14: independently review the evidence and decide whether the candidate is suitable for integration.
- To avoid blocking the vertical slice, the prototype may use the previously confirmed detector implementation behind a stable interface, with its limitations documented. Do not silently substitute the unaccepted candidate or weaken safety gates.
- E005.4 held-out acceptance remains a separate, blocked decision. No E005 merge or benchmark approval is implied by this strategy update.

### BRAIN-OS v0.1 vertical-slice workstream

This is a cross-cutting integration workstream, **not a renumbering of E006 or a replacement for the canonical milestones**. It reuses accepted E003/E004 capabilities and keeps the original mission, model-independent core and shared-memory architecture.

| Increment | Scope | Minimum demonstrable outcome |
|---|---|---|
| V0.1-1 — Goal and task contract | Goal intake, structured task, constraints, success criteria and task state | A natural-language goal becomes a validated, inspectable task record |
| V0.1-2 — Cognitive cycle | Attention/routing, knowledge retrieval, hypotheses, reasoning and evidence assessment | The system can identify what it knows, what it does not know and what to test |
| V0.1-3 — Learning and memory | Reuse E004 persistence/classification; record observations, provenance and justified updates | A validated discovery survives process restart and can be retrieved |
| V0.1-4 — Bounded execution | Planner, tool/action interface, sandbox boundary, execution journal and human approval boundary | A small task is executed with inputs, outputs and decisions recorded |
| V0.1-5 — Evaluation and recovery | Compare expected/actual outcomes, detect errors, assess confidence and recover safely | Failed or changed assumptions are surfaced; justified learning is persisted |
| V0.1-6 — Integrated v0.1 demonstration | Connect the preceding increments into one goal-to-result loop | Repeatable end-to-end run, trace, persisted knowledge, tests and limitations report |

### First demonstration and acceptance

Use a purpose-built Node.js sample application, not employer-confidential code. The first bounded task is to inspect an unfamiliar booking workflow, infer its documented behaviour from supplied source and tests, answer structured questions, and make one small, reversible change or generate a verified change proposal.

Minimum acceptance:
- one command or chat entry point starts a complete goal-to-result cycle;
- each stage emits structured, inspectable state and a trace;
- retrieval distinguishes validated knowledge from hypotheses and unsupported claims;
- evidence and provenance accompany material conclusions;
- persistence survives a fresh process restart;
- actions execute only inside the approved sandbox and consequential changes require explicit human approval;
- tests verify both a successful path and at least one misleading-evidence or execution-failure path;
- report task success, correctness, latency, memory/resource use, interventions, uncertainty and known limitations;
- the core remains operational with external LLM adapters disabled. An LLM may optionally assist language input/output but is not the authoritative reasoning or memory engine.

### What remains after v0.1

After the vertical slice is demonstrated, deepen capabilities in this order based on measured bottlenecks: knowledge improvement and calibration (E005), collective verification/sharing (E006), autonomous planning and recovery (E007), and broader real-world transfer (E008). Language, coding, web research, robotics, Quick BRAIN and cluster/Intelligence Grid remain applications or later scale targets over the same shared core, not separate authoritative brains.

### Operating rules for the new priority

- Keep the three-workflow GitHub Actions policy: BRAIN-OS CI, BRAIN-OS Release Validation and BRAIN-OS Monitor.
- Reuse accepted code and tests; do not rerun historical experiments without a specific evidence reason.
- Keep the prototype small, typed, modular and CPU-first. Avoid introducing heavyweight infrastructure or mandatory external model services.
- Each increment must be runnable and tested; integration is continuous, not postponed until all components are built.
- Preserve explicit status labels: implemented, simplified, experimental, deferred. Never present a stub as a working capability.
- The repository remains the durable source of truth. Update this plan, the experiment roadmap and the active workstream tracker together.
