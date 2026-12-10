# BRAIN-OS / CELL-OS — Master Plan

**Last audited:** 2026-12-10  
**Audited source:** `main` at `195fb97ab880325f8b32e6b0facb8f0b7fcbb60f`  
**Current CI evidence:** [BRAIN-OS CI run 48549108881](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48549108881) — passed on that exact main commit.  
**Purpose:** One simple, evidence-based plan for what exists, what is incomplete and what we build next.

---

## 1. Mission

Build one general-purpose, application-neutral intelligence system that can:

1. understand a goal and its constraints;
2. retrieve and assess relevant knowledge;
3. generate and compare possible solutions;
4. plan and act within explicit authority;
5. observe what happened and verify outcomes;
6. learn from reliable evidence, correct its knowledge and retain the history;
7. transfer what it learns to new tasks and domains.

**AGI is the long-term research ambition, not an achieved capability.** A passing test proves only the specific behavior tested.

BRAIN-OS is the cognitive software architecture. CELL-OS is a possible distributed computational substrate for hosting or scaling it. The simulated cells in this repository are not physical cells, biological neurons or a proven hardware substrate.

## 2. Architecture rules

- **One shared core:** language, coding, research, science, assistants and robotics are applications of the same cognitive system, not separate authoritative brains.
- **Model-independent first:** goals, memory, planning, evidence, validation and learning must work without an LLM. Models may be optional adapters for language or specialist tasks.
- **Evidence before belief:** distinguish observation, inference, hypothesis and validated knowledge. Preserve source, provenance, uncertainty and revision history.
- **Separate proposal, approval, execution and verification:** a plan is not permission; an action result is not proof of success.
- **Small end-to-end increments:** finish and test a working slice, then deepen each layer.
- **CPU-first and resource-aware:** measure memory, latency, CPU, storage and energy before adding GPU or cluster complexity.
- **No unsupported completion claims:** architecture documents, open PRs, synthetic demonstrations and green unrelated CI are not proof that a capability is complete.

## 3. What is implemented

The statuses below refer to code present on `main`, tests and retained validation evidence. “Complete” is always limited to the stated scope.

| Area | Status | What the repository actually demonstrates |
|---|---|---|
| E001 baseline | **Complete — historical baseline** | A bounded 100-cell computational baseline with reproducible code/tests. It is a simulation, not hardware. |
| E002 adaptive collective | **Implemented — evidence audit still needed** | A sequence of cell/agent experiments through E002.18 covers local learning, communication, resilience and selective information acquisition. Source and tests are present. Do not mark the entire series scientifically accepted from code presence alone: the current E002.18 results document still says benchmark results are pending. |
| E003 independent learning | **Complete within synthetic scope** | E003.1–E003.5 contain bounded hypothesis, experiment-selection, revision, repeated-learning and held-out validation experiments. The documented results support those specific synthetic tasks, not open-ended discovery or general intelligence. |
| E004.1 / E004.1P persistence | **Complete as an embedded persistence foundation** | Shared SQLite knowledge storage, typed records/relations, transactions, revisions, WAL mode, pagination, restart and persistence tests. SQLite is the embedded reference; this is not a distributed database. |
| E004.1G graph evaluation | **Complete as an evaluation** | Graph adapters, abstraction summaries/cache and backend comparisons exist. Neo4j was evaluated; it is not a mandatory production runtime. A knowledge graph is not a causal world model. |
| E004.2A activation | **Complete within bounded scope** | Deterministic, synchronous activation waves with excitatory/inhibitory connections, thresholds and decay. It is not a biological brain simulation or a complete reasoning engine. |
| E004.2B classification and relations | **Complete within bounded scope** | Typed knowledge, epistemic status, confidence, provenance, evidence references, proposed/validated relations and deterministic associative retrieval. Retrieval is lexical plus explicit graph traversal, not human-like semantic understanding. |
| CIV-001 integration | **Complete within bounded synthetic scope** | A tested path connecting persisted knowledge, classification, relations, activation and evidence-gated retrieval. It does not merge the E001–E003 algorithms into one learner or prove general cognition. |
| Shared ingestion | **Implemented and tested** | Source registration, record validation/adaptation, resumable ingestion, quarantine, SQLite persistence and restoration into shared E004 knowledge. It is an ingestion pipeline, not autonomous knowledge discovery or evidence verification by itself. |
| E005.1 benchmark | **Complete — measurement foundation** | Deterministic six-scenario benchmark structure, baselines, metrics and leakage controls. Current main CI runs the baseline. This is not a passing BRAIN-OS candidate result. |
| E005.2 revision persistence | **Implemented and tested — learning policy incomplete** | Append-only revision events and current-belief heads in the shared SQLite database, with atomic record/event/head updates and restart/concurrency-oriented tests. The repository records decisions; it does not itself establish that a revision decision is scientifically correct. |
| BRAIN-OS task runtime V0.1–V0.2 | **Foundation implemented and integrated** | Goal/task contracts, retrieval, deterministic capability planning, bounded execution, evaluation, recovery proposals/review, replanning, execution authorization, durable one-use approval ledger and crash reconciliation. These are reusable foundations, not a complete autonomous Agent OS. |
| Synthetic booking vertical slice | **Complete as a local demonstration** | A local Node.js workflow uses synthetic policy/knowledge, SQLite persistence, registered capabilities and verification. It does not book real inventory, take payment or send external messages. |
| Thirukkural/Tamil application | **Prototype implemented** | A bounded Tamil acquisition/translation path and Kural-focused examples use shared ingestion, classification and SQLite. Coverage and interpretation remain limited; this is not general Tamil understanding or translation. |

### Current engineering validation

The audited main commit passed BRAIN-OS CI run [48549108881](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48549108881). Its core job passed the shared-core suite, task/runtime contract tests, booking-demo tests, the dedicated E004.1P concurrent WAL startup regression and the E005.1 baseline benchmark.

The workflow's conditional standalone execution-authorization, durable-ledger and reconciliation jobs were skipped for this main push. The shared core suite includes the runtime test suite; the dedicated component PR runs remain useful additional evidence. A passing CI run is engineering regression evidence, not scientific acceptance or release approval.

## 4. Important gaps and limitations

These are the actual gaps that determine the next work. They are not optional future polish.

### Cognition and planning

- The current planner maps each success criterion to an explicitly declared capability and topologically orders dependencies. It does **not** independently decompose arbitrary natural-language goals or generate and compare competing solution candidates.
- There is no general candidate evaluator using expected benefit, cost, risk, confidence, resource limits and reversibility.
- The cognitive cycle retrieves and classifies knowledge and exposes open criteria. It is deliberately small; it is not a complete reasoning loop.
- SQLite retrieval is primarily token overlap. Associative retrieval follows explicit relations. General semantic retrieval, analogy and robust multi-step inference remain open.
- Activation is a separate deterministic substrate. It is not yet a demonstrated attention/reasoning controller integrated across all cognitive stages.

### Memory and learning

- The shared knowledge store exists, but working, episodic, semantic and procedural memory are not yet four complete, independently evaluated subsystems.
- E005 has a benchmark and revision-persistence foundation. The shared cognitive policy that detects prediction error, generates alternatives, chooses verification, decides when to revise and learns from outcomes is not yet accepted end to end.
- Revision persistence accepts caller-provided decision/evidence metadata. It must not be mistaken for an independent evidence gate or a proven belief-revision algorithm.
- No accepted general-purpose continual-learning, transfer-learning or causal world-model capability is demonstrated.

### Execution and autonomy

- The bounded executor is a process-local capability boundary, **not** an operating-system or container sandbox. An adapter that ignores AbortSignal cannot be forcibly terminated by the runner.
- Durable approval depends on host-authenticated reviewer identity and injected verification. The ledger is not an identity provider.
- Crash reconciliation records evidence-backed decisions but does not guarantee exactly-once external side effects or provide a distributed lease.
- The synthetic booking demo is manually wired to two local capabilities. It does not demonstrate autonomous operation against real services.
- The general loop still needs a first-class, trusted observation/outcome contract connected to execution, evidence verification, reconciliation, recovery and learning.

### Engineering and product gaps

- Several SQLite adapters still initialise WAL directly rather than using one shared bounded startup/retry path. Standardise this and add concurrent first-open tests for each adapter.
- The ingestion orchestrator uses an in-memory classification view alongside durable writes. Its code documents the possibility of partial in-memory insertion if a later operation fails; make retry/rebuild behavior explicit and test failure recovery.
- Knowledge retrieval must distinguish proposed from validated relations in decision-critical paths. A proposed relation is not proof.
- The repository contains many legacy/experiment workflows. The workflow directory has grown well beyond the intended three canonical workflows. Consolidation is needed so routine CI, release validation and monitoring are clear and predictable.
- Branch protection, required checks and independent review controls must be verified before relying on them. This audit could not re-read branch-protection settings with the connected GitHub permission.
- The Release Validation workflow is separate from ordinary CI and must be run deliberately before a release.

## 5. Not implemented on main

The following are goals or work in unmerged branches/documents, not completed main-branch capabilities:

- general autonomous solution generation and selection;
- a complete observe → verify → reconcile → recover → learn task loop;
- an accepted E005 cognitive knowledge-improvement policy and independent held-out candidate evaluation;
- E006 multi-agent collective intelligence and evidence-gated knowledge sharing;
- a general Agent OS that handles unfamiliar tasks rather than fixed registered workflows;
- E008 real-world problem solving, including a behavior-preserving software migration;
- a general coding intelligence and autonomous repository engineering product;
- live web research with independent claim-level source validation;
- general-purpose language understanding/translation beyond the current bounded Tamil prototype;
- multimodal perception, a predictive/causal world model, physical robotics control, Quick BRAIN/mobile deployment or a distributed intelligence cluster.

Open or draft pull requests do not change this status until their code is reviewed, validated and merged. In particular, the V0.3 task-engine proposals, A0/A1 application proposals, E005.3 experiment proposals and later Tamil acquisition work must be assessed on their own code and evidence; their titles or roadmap claims are not acceptance evidence.

## 6. The target system — one simple view

```text
User / Application / Environment
              |
       Goal + Constraints
              |
      Cognitive Controller
              |
   +----------+-----------+
   |                      |
Shared Memory         Candidate Solutions
   |                  Generate / Compare
Evidence +             Cost / Risk / Value
Knowledge                    |
   |                     Select Plan
   +----------+--------------+
              |
       Approval / Policy
              |
       Bounded Execution
              |
       Trusted Observation
              |
    Outcome + Evidence Check
              |
      Reconcile / Recover
              |
       Validated Learning
              |
       Shared Memory
```

All applications use the same core through adapters. The LLM, if present, is an optional language or specialist adapter; it is not the source of truth, durable memory, approval or validation.

CELL-OS may later provide a distributed cellular substrate for parts of this architecture. First prove the cognitive loop on one ordinary CPU machine. Scale only when measurements show a real benefit.

## 7. The delivery plan

Build one small complete end-to-end system first. Then deepen each layer. Keep each increment small enough to test and review.

### Phase 0 — Stabilise the existing foundation

1. Audit and fix the SQLite WAL startup path across the knowledge, ingestion, revision and execution repositories.
2. Add failure/restart tests for ingestion and revision persistence, including partial-write and retry behavior.
3. Make the evidence boundary explicit: provenance, source identity, scope, freshness, independence and conflicts.
4. Consolidate automation into three canonical workflows:
   - **BRAIN-OS CI:** shared-core and active-milestone regression;
   - **BRAIN-OS Release Validation:** complete release gate and retained evidence;
   - **BRAIN-OS Monitor:** read-only health and failed-run notifications.
5. Keep historical experiment workflows manual or archived; do not run old experiments as routine CI.
6. Verify branch protection, required checks and independent review before changing merge policy.

**Exit:** stable persistence, deterministic recovery, clear automation and reliable evidence for the existing foundations.

### Phase 1 — Complete the single-machine task loop

Build the following connected path using synthetic tasks first:

1. **Goal understanding:** structured goal, constraints, success criteria and clarification when information is missing.
2. **Knowledge retrieval:** shared memory retrieval with provenance and explicit uncertainty.
3. **Candidate generation:** produce multiple feasible approaches from registered capabilities and available knowledge.
4. **Candidate selection:** compare success likelihood, evidence, cost, risk, time, resource use and reversibility.
5. **Planning:** create a dependency-checked plan with stable task, plan, step and attempt identities.
6. **Approval:** bind human approval to the exact plan and action scope; preserve one-use durable controls.
7. **Execution:** bounded, isolated capability adapters; consequential actions require explicit approval.
8. **Observation:** capture trusted outcomes independently of adapter claims.
9. **Verification:** link observations to scoped, fresh, provenance-bearing evidence and task criteria.
10. **Recovery:** classify failure/unknown/conflict, propose a revised plan, require review and never silently retry consequential actions.
11. **Learning:** update shared knowledge only after validation; retain the prior version and full lineage.

Demonstrate the complete loop on several deterministic synthetic tasks, not only booking. Include successful, failed, timed-out, ambiguous, stale-evidence and interrupted-execution cases.

**Exit:** a reproducible end-to-end run can show what it planned, why it selected the plan, what was approved, what actually happened, what evidence supports the outcome, what remains unknown and what was learned. No step may claim completion without verification.

### Phase 2 — Complete E005 knowledge improvement

1. Connect the E005.1 benchmark to the actual shared cognitive learning policy.
2. Implement prediction-before-observation, prediction-error detection and competing explanations.
3. Select verification actions based on expected information value and cost.
4. Distinguish genuine change from transient noise, dependent/misleading evidence and context/definition mismatch.
5. Use the E005.2 append-only revision store for validated revisions only.
6. Freeze protocol, baselines, thresholds and fresh development/held-out ranges before evaluation.
7. Run independent evaluation only after explicit approval of the experiment design and seed range.

**Exit:** the candidate measurably improves held-out prediction/decision quality over controls, avoids unjustified revisions, preserves lineage and reports calibration and failure cases. A benchmark harness or persistence layer alone does not complete E005.

### Phase 3 — E006 collective intelligence

1. Compare independent agents, unverified sharing and evidence-gated sharing.
2. Give each agent local evidence and a clear scope of authority.
3. Share compact, provenance-bearing knowledge rather than unverified conclusions.
4. Detect duplicate/dependent sources and conflicting claims.
5. Measure whether collaboration improves accuracy, sample efficiency or cost over the best single-agent baseline.

**Exit:** collaboration produces a repeatable, statistically supported benefit without increasing unsupported knowledge promotion.

### Phase 4 — E007 general Agent OS

1. Generalise task understanding, candidate generation, planning and evaluation beyond fixed demonstrations.
2. Add working context, episodic experience, semantic knowledge and procedural skills with explicit lifecycle contracts.
3. Add task scheduling, resource budgets, cancellation, progress monitoring and safe delegation.
4. Support replaceable tools and models without making any provider authoritative.
5. Validate unfamiliar multi-step tasks and cross-domain transfer.

**Exit:** the system solves a defined suite of unfamiliar tasks with traceable evidence, bounded authority and measurable performance against baselines.

### Phase 5 — E008 real-world problem solving

Start with a sandboxed software-engineering task, such as a small behavior-preserving migration from a legacy service to a modern runtime.

The system must:
- inspect and map the existing code;
- identify behavior and dependencies;
- propose alternative migration plans;
- select a plan using risk and cost;
- make changes in an isolated workspace;
- run existing and newly derived tests;
- detect regressions and recover safely;
- produce a reviewable diff and evidence report;
- adapt to a changed requirement without losing prior validated behavior.

Only after this succeeds should the same core be applied to larger software migrations, research, language tasks or robotics.

**Exit:** independently reviewed, behavior-preserving results on real but sandboxed tasks, including changed requirements and failure recovery.

### After E008 — research directions, not current commitments

- predictive and causal world models;
- cross-domain transfer and continual learning;
- multimodal perception and grounded generation;
- Quick BRAIN for constrained local/mobile devices;
- distributed BRAIN-OS nodes and CELL-OS/Intelligence Grid;
- robotics and embodied intelligence.

These remain future research. Do not bypass E005–E008 to pursue them.

## 8. How we work

- One active implementation increment at a time; split PRs only for real dependencies.
- Every increment includes code, tests, exact-head CI, limitations and a short review.
- Keep the main branch as the accepted implementation baseline. Unmerged branches are proposals.
- Never mark an experiment accepted from ordinary software CI alone.
- Never weaken acceptance gates to make a run pass.
- E005.3 experiments, seed allocation and held-out-data access require explicit user approval of a frozen protocol and a genuinely fresh range.
- Never merge or approve a PR on the user's behalf without explicit authorisation.
- Update this master plan when the actual architecture or accepted evidence changes. Do not maintain competing status spreadsheets or duplicate trackers.

## 9. Immediate next increment

**Complete Phase 0's focused persistence/evidence audit, then build the missing trusted observation-to-learning path as the next end-to-end slice.**

Before extending the V0.3 proposal branches, review their actual code against `main`, retain only sound changes, and validate the resulting combined head. Do not assume a stacked open PR is complete or safe merely because a downstream branch exists.

## 10. Honest completion statement

BRAIN-OS currently has useful, tested foundations for adaptive collectives, synthetic independent learning, persistent shared knowledge, deterministic activation, knowledge classification, bounded planning/execution, approval and crash reconciliation.

It does **not yet** demonstrate general autonomous reasoning, robust semantic understanding, a complete knowledge-improvement loop, general-purpose Agent OS behavior, real-world transfer, consciousness or AGI.

The next goal is not to add more architecture layers. It is to connect the existing foundations into one small system that can independently plan, act safely, observe, verify, recover and learn — and prove each part with reproducible evidence.
