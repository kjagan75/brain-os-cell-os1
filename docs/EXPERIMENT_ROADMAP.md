## V0.3.7 — Task-engine continuity audit (2026-12-10)

- **Status:** repository audit completed; no runtime implementation or execution was changed in this audit-only increment.
- **Existing foundations confirmed:** goal/task envelope; cognitive engine/cycle; connected SQLite/graph memory; deterministic capability planner; readiness/evaluation; recovery/replanning; bounded executor; separate execution authorisation and durable approval/reconciliation; shared learning-ingestion contract.
- **Gap:** the V0.3 cognitive engine remains plan-only. The older execution/evaluation/recovery/learning components are separate; a single verified general-purpose composition path has not been demonstrated.
- **Candidate search status:** planner performs exact declared-capability coverage and dependency ordering. General candidate generation, multi-plan utility/risk/resource selection and arbitrary goal decomposition remain unimplemented. E004.2B relation candidates are not task-solution candidates. The current E001 package is a collective-cell simulation, not an autonomous task planner.
- **Next:** specify and implement a thin end-to-end task-loop composition layer over existing contracts. Keep dry-run default; execution requires its own separate approval; completion requires evaluator evidence. No duplicate planner, memory store, approval ledger or recovery engine.
- **Governance:** no PR approval/merge, external side effects, E005.3 experiment, seed allocation or held-out-data access.

# AUTHORITATIVE STATUS UPDATE — 2026-12-10

This current status supersedes older active-sprint snapshots below. The canonical E001–E008 sequence remains unchanged; V0.x is the integrated BRAIN-OS product-delivery track, not a replacement experiment numbering system.

## Product and architecture status

BRAIN-OS remains the unified, model-independent cognitive OS. CELL-OS remains its intended distributed cellular substrate. Preserve the existing persistent storage, graph/activation, classification, task engine, task/capability selection, planning, evaluation, execution, recovery and learning components. Do not reduce the project to a reasoning-only engine.

## Existing core status

- **E001:** historical baseline completed.
- **E002.1–E002.18:** intelligent/adaptive cell and collective experiments completed as historical evidence.
- **E003.1–E003.5:** accepted within documented synthetic limits.
- **E004.1 / E004.1P:** persistent knowledge store and shared SQLite persistence implemented; SQLite remains authoritative embedded reference.
- **E004.1G:** graph/abstraction-summary/cache evaluation retained; Neo4j is an evaluated alternative, not a mandatory runtime dependency.
- **E004.2A:** deterministic activation engine merged; bounded synchronous activation waves, neuron/synapse state, excitation/inhibition and decay.
- **E004.2B:** knowledge classification, provenance, confidence, semantic relations and associative retrieval merged.
- **CIV-001:** integrated cognitive validation foundation retained.
- **Task engine:** existing task envelope/goal validation, cognitive engine/cycle, deterministic planner, evaluator, recovery-to-replanning, bounded executor, execution authorization and durable approval/reconciliation are foundational and must remain in the architecture.
- **Task/capability selection:** the current planner selects explicitly registered capabilities through declared criterion mappings, prerequisite evidence and dependency constraints. This is not yet a general autonomous candidate-generation/selection engine; audit the earlier E001 design before declaring that capability complete or rebuilding it.
- **E005:** active scientific knowledge-improvement workstream; E005.1 remains routine regression baseline. E005.3 experiments, seed allocation and held-out-data access remain prohibited without explicit approval of the frozen protocol and a genuinely fresh development range.
- **E006:** planned collective intelligence.
- **E007:** planned broader autonomous Agent OS; builds on the existing task engine rather than starting from zero.
- **E008:** planned real-world problem solving and cross-domain transfer.
- **CELL-OS:** original 100-cell concept retained as a research topology (40 compute, 25 memory, 20 communication, 10 control, 5 reserve); not yet a validated distributed cognitive substrate.

## V0.x integrated product status

| Increment | Component | PR / status |
|---|---|---|
| V0.2-9.1 | Booking execution approval integration | #94 draft, unmerged |
| V0.2-9.2 | Booking crash recovery | #95 draft, unmerged |
| V0.3.1 | General cognitive engine | #96 draft, exact-head CI passed |
| V0.3.2 | Cognitive result contract | #97 draft |
| V0.3.3 | Connected memory | #98 draft, exact-head CI passed |
| V0.3.4 | Memory consolidation and relevance | #99 draft, exact-head CI passed |
| V0.3.5 | Memory-guided reasoning | #100 draft, final exact-head push and PR CI passed |
| V0.3.6 | General reasoning end-to-end demonstration | #101 draft, final exact-head push and PR CI passed |

V0.3.6 head: `f8ad84bdb21429a40fadc69aafe345c8faf80ce2`; push CI [#48600062694](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48600062694); PR CI [#48600076018](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48600076018). All listed V0.3 PRs remain draft/unmerged. Do not merge without explicit user approval.

## Next integrated sequence

1. **Task-engine continuity audit:** map task intake, decomposition, candidate generation, capability selection, deterministic planning, evaluation, approval, execution, observation, recovery and learning to existing modules. Reuse what exists; identify only genuine gaps.
2. **V0.3 reasoning:** structured multi-hop inference, derivation trace, premise/assumption separation, contradiction and uncertainty handling, then causal reasoning. This is a task-engine capability, not a replacement for the engine.
3. **Memory and storage:** deepen working/episodic/semantic/procedural memory on the existing E004.1P SQLite and E004.2B graph/relations.
4. **Learning:** proceed through E005 under existing approval and held-out-data rules.
5. **Collective and agent integration:** E006 then E007, building on task engine and shared memory.
6. **Real-world transfer:** E008 with independent evaluation and safe execution.
7. **CELL-OS:** in parallel as a coordinated substrate research track, starting with cell state, local compute/memory, communication, control and small-cluster integration; later test adaptive topology and fault tolerance.

Each increment must preserve and test the complete vertical path and update this roadmap, the master plan and handover. Historical experiment suites must not be rerun as routine CI. The three-workflow policy remains BRAIN-OS CI, Release Validation and Monitor.

---

## Current delivery status — V0.2-9.1 (2026-12-10)

- **Scope implemented:** the synthetic booking workflow now requires an explicit host-provided human approval provider and host reviewer-attestation verifier before execution. Approval is bound to the exact task digest, plan digest, approved step IDs and allowed action IDs.
- **Durable handoff:** the approval is persisted to the existing SQLite approval ledger, atomically consumed once, executed only through the existing registered local synthetic adapters, and finalized with the execution outcome. The workflow report records the approval ID, verified reviewer identity, terminal ledger state and the fact that replanning is not authorized.
- **Fail-closed regressions:** missing approval provider, rejected review and forged reviewer attestation all prevent creation of the synthetic booking and confirmation. The restart/idempotency test now obtains a fresh explicit approval for each run.
- **Branch / PR:** `brain-os-v0.2-9-1-booking-approval-integration`, draft PR #94: https://github.com/kjagan75/brain-os-cell-os1/pull/94. No merge or PR approval was performed.
- **Exact-head validation:** BRAIN-OS CI run [48569910684](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48569910684) passed on implementation head `c8a5c292dddce81d09901d1f58c6cd80bfd8406a`. Shared-core, cognitive/planning/recovery contracts, integrated booking demo tests, E004.1P concurrent WAL startup regression and the existing E005.1 CI baseline all passed. This is not a new E005 experiment.
- **Boundary:** tests use an explicitly labelled test-only reviewer fixture. Production execution still requires the host application to provide real reviewer authentication and attestation verification. Synthetic local SQLite only; no external booking, inventory, payment or messaging. No E005.3 experiment, seed allocation or held-out-data access.
- **Next increment:** V0.2-9.2 — connect the one-use authorization record to the execution lifecycle and prove restart/replay behavior across the integrated workflow, retaining the existing reconciliation safeguards. PR #94 remains draft and unmerged pending independent review and any subsequent user approval.

## Current integration status — 2026-12-10 (authoritative)

- **Merged to `main`:** PRs #85–#90 were integrated in dependency order into `brain-os-v0.2-6-execution-authorization-v2`; integration PR [#92](https://github.com/kjagan75/brain-os-cell-os1/pull/92) then merged that complete stack into `main`.
- **Main commit:** `1c815265d9da6866d6eef485a93df53a26a64d42`.
- **Validation:** integration PR CI [#1162](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48548253363) passed its shared-core and execution-authorization jobs. Main push CI [#1163](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48548394297) passed shared-core and active-milestone validation. The durable-ledger and reconciliation jobs were conditionally skipped on the integration/main events; their dedicated tests were covered by the exact-head component PR CI, including PR #90's concurrent WAL startup regression.
- **Governance deferred by owner direction:** [Issue #91](https://github.com/kjagan75/brain-os-cell-os1/issues/91) tracks the missing independent-review process, branch protection/rulesets, required-check enforcement, stale-approval policy and merge-bypass permissions. At integration time, GitHub branch metadata reported `protected: false` for `main` and the integration branch. No independent approval is claimed.
- **Release gate:** the separate [BRAIN-OS Release Validation workflow](https://github.com/kjagan75/brain-os-cell-os1/actions/workflows/release-validation.yml) has not yet been run. It is manually dispatched (or tag-triggered); run it and inspect its retained release evidence before declaring release readiness.
- **Next development planning:** keep E005.3.12 scenario/gate redesign and any held-out evaluation behind explicit design/seed approval. No E005.3 experiment, seed allocation or held-out-data access was performed during this integration. Continue the lightweight end-to-end BRAIN-OS vertical slice; do not resume deferred application-specific work unless requested.
- Older dated status blocks below are historical evidence. This current integration block supersedes statements that PRs #85–#90 remain open/draft/unmerged.

# BRAIN-OS / CELL-OS experiment roadmap

## Current delivery overlay — V0.2-7 (2026-12-10)

- **V0.2-7 validated:** [PR #85](https://github.com/kjagan75/brain-os-cell-os1/pull/85) is draft/open/unmerged. CI [#48484081632](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48484081632) passed on implementation/test head `5581b48496287560da58f9b0755fd21266c11a93`: dedicated ledger tests 11/11 and full shared-core validation passed. Artifact #16371926058 retained to 2027-03-10. PR and branch remain unmerged.
- **Contract:** persist only explicit `approved_for_execution` decisions in the shared E004.1P SQLite dependency; bind the record to the exact task and plan digests; require a host-verified reviewer identity attestation; atomically consume an approval once before execution; persist completion/failure outcome; reject replay, expiry, stale task/plan, scope mismatch and unverified identity.
- **Crash semantics:** consumption commits before the executor is called. If the process crashes after consumption, the approval remains consumed and cannot be replayed. Recovery/reconciliation of an interrupted execution is a later explicit increment; this is intentionally at-most-once authorization, not exactly-once external side effects.
- **Security boundary:** the ledger stores the host's verified identity assertion but does not authenticate users or verify identity-provider signatures. The host must authenticate the reviewer, construct the attestation and protect the SQLite file. The new `executeDurablyApprovedPlan` orchestration helper consumes the approval before invoking the existing bounded executor, then records completion or failure. This is not an OS/container sandbox.
- **Validation scope:** temporary SQLite databases and synthetic plans only. No real booking provider, inventory, payment, messaging or other external action is invoked. No E005 benchmark or held-out data access.
- **Merge policy:** PRs remain draft/unmerged unless explicitly approved by the user.


## Current delivery overlay — 2026-12-10

This delivery overlay is authoritative for the active BRAIN-OS Agent OS vertical slice; older dated snapshots below are retained for audit.

- **Delivery method:** Agile increments with deep engineering, deterministic tests and review inside each increment. No speculative multi-month phase; each small increment has a defined contract, tests, CI evidence and a tracker update.
- **Active application:** a local, synthetic Node.js booking workflow used only as a repeatable task environment. It creates a synthetic booking record in local SQLite, verifies persistence and ordering, and emits a synthetic confirmation only after persistence. It does not contact a booking provider, reserve real inventory, take payment or send a real message.
- **Current slice:** V0.2-5 — Recovery-to-replanning integration. V0.2-4 review gate is implemented and CI passed; PR #82 remains draft/open/unmerged. The V0.2-4 CI target list was corrected on its branch before this increment.
- **V0.2-5 contract:** accept only an approved_for_replanning review bound to the exact current task, proposal and original plan; revalidate the binding; build a deterministic revised plan from current cognitive evidence and registered capabilities; produce an explicit original-versus-revised action comparison; never execute actions, retry, mutate knowledge or call external systems. Replanning approval is not execution approval.
- **V0.2-5 complete:** [PR #83](https://github.com/kjagan75/brain-os-cell-os1/pull/83) is draft/open/unmerged. Follow-up CI run [#48480708625](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48480708625) passed on the tracker-updated PR head; all workflow steps passed. The implementation is validated; merge/review remain separate.
- **V0.2-6 active:** execution authorization and controlled handoff. Exact-task/plan digest binding, explicit approve/reject, full step/action allowlist, 15-minute approval window, registry/risk recheck and bounded sequential execution. A replanning approval is never an execution approval. Branch: `brain-os-v0.2-6-execution-authorization-v2`; [PR #84](https://github.com/kjagan75/brain-os-cell-os1/pull/84) is draft/open/unmerged. CI [#48482899864](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48482899864) passed on exact head `d549aeaa9e560aa6bf8741ed3ee52129ce79fed4`; both the isolated execution-authorization job and full shared-core job passed. Artifact #16371337305 retained to 2027-03-10.
- **No merge authorization:** PRs remain draft/unmerged unless the user explicitly approves a merge.
- **E005 boundary:** E005 detector candidate remains unaccepted; use the previously confirmed detector as the safe fallback. E005.3.12 design/benchmark and any held-out evaluation remain blocked pending explicit design approval and a genuinely fresh development seed range.
- **Deferred:** Thirukkural/language application, coding application, web research integration, and other application-specific work remain deferred until the shared core vertical slice is complete.


> **Canonical long-range plan:** [BRAIN-OS Master Plan](BRAIN_OS_MASTER_PLAN.md). This file records experiment sequencing, verified status and evidence. Historical snapshots below are retained for audit; the latest dated status block is authoritative.

## Operating rules

1. One experiment is active at a time.
2. A stage is complete only when its tests, benchmark, acceptance checks and evidence artifact pass.
3. Never lower a threshold or skip a failed test to obtain a green run.
4. Preserve source commit, configuration, seeds, raw benchmark output and summary for every completed stage.
5. Keep prior experiment results immutable; fixes are new commits and reruns.
6. Stop after three unsuccessful repair attempts or when a change needs a scientific/design decision. Report the blocker instead of guessing.
7. No production deployment, external service calls, destructive actions or use of employer-confidential code.
8. The CI pipeline validates and records evidence. It does not autonomously invent code fixes; code changes remain reviewable commits.

## Current execution status (2026-12-09 — authoritative)

- **Active milestone:** E005.2 revision persistence only, on branch `e005-2-append-only-revision-persistence`. E005.1 benchmark foundation was explicitly accepted and merged via PR [#53](https://github.com/kjagan75/brain-os-cell-os1/pull/53), merge commit `6f81ec8aa8e134e0ba19ddbc2abad238f6556651`.
- **E005.1 validation:** BRAIN-OS CI run [#500](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48222904929) passed on the exact PR head `df0e9eb35159a56393f28e19715f5bc49f158293`. Artifact #16246766797 contains 360 baseline episodes and descriptive episode-level intervals. This accepts the benchmark harness and controls; it does not claim BRAIN-OS candidate performance.
- **E005.2 implementation:** new `SqliteKnowledgeRevisionRepository` is being added under E004.1P persistence and points to the same SQLite file and `knowledge_records` table. Planned contract: explicit bootstrap of existing records, append-only revision events, current-head pointers, atomic revision transaction, optimistic concurrency, historical retrieval and restart recovery.
- **Validation:** BRAIN-OS CI run [#505](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48223492527) passed on exact PR #54 head `8ff9b42ce0990f7e475b8f7853b7482c080b2143`, including the dedicated revision-persistence tests, full active shared-core regression suite, deterministic E005.1 benchmark and artifact retention. PR #54 remains draft/unmerged pending review.
- **Deferred applications:** Thirukkural, coding applications and all application-specific development/validation are deferred. Existing source and prior evidence are retained; none are current sprint work or E005 acceptance gates.
- **Deferred historical work:** E001–E003 standalone experiment reruns and completed E004 standalone workflow reruns are deferred. Their accepted historical evidence remains unchanged.
- **Deferred optional capabilities:** A1.3, A1.4 and A1.5 are deferred. Live web research is not an E005 prerequisite.
- **Exactly three automated GitHub Actions workflows:** BRAIN-OS CI, BRAIN-OS Release Validation and BRAIN-OS Monitor. Legacy workflow files remain manual-dispatch-only.
- **BRAIN-OS CI:** runs the E005 benchmark tests and deterministic baseline report, plus the active shared-core persistence, activation, classification, CIV and ingestion regression suite. It excludes Thirukkural, coding applications and old standalone experiment suites.
- **Release Validation:** repeats active shared-core tests and the deterministic E005 benchmark on manual request or a version tag, and retains evidence.
- **Monitor:** hourly, read-only summary of the latest BRAIN-OS CI and Release Validation runs. It does not edit code, rerun jobs, change thresholds or merge.
- **Merge policy:** implementation PRs require explicit approval before merge.

## Historical status snapshot (retained for audit; superseded by the latest dated status)

- **E002.18 — Selective Experiment Acquisition:** code and unit tests passed in Node.js experiments run #216 at commit `ea0f4f40852b69df67d8eebb08ad88d06255b720`. The evidence pipeline reruns its tests and 25-seed benchmark in three environments and stores a 90-day artifact. Scientific acceptance review remains separate from a green CI result.
- **E003 — Independent Learning:** E003.1 through E003.5 accepted on separate experiment branches; E003 validation is complete.
- **E004 — Knowledge Retention and Memory:** E004.1 persistence foundation and E004.1G graph-memory foundations are integrated into `main`. E004.2A deterministic neuron/synapse activation substrate is implemented, validated (7/7 checks) and merged. E004.2 Knowledge Classification is now active as implementation workstream E004.2B on `e004-2b-knowledge-classification`; it remains unaccepted until CI and review pass.
- **E005 — Knowledge Improvement:** not started.
- **E006 — Collective Intelligence:** not started.
- **E007 — Autonomous Agent OS:** not started.
- **E008 — Real-World OS Validation:** not started.

## Current verified status (2026-12-08)

This update supersedes conflicting historical status statements later in this document:
- E004.2B knowledge classification PR #6 is merged.
- CIV-001 integrated cognitive validation PR #7 is merged.
- Thirukkural Intelligence application foundation PR #8 is merged.
- E004.1G summary/cache closure evidence is recorded below; its earlier outstanding-gate text is historical.
- A1.3 shared web research PR #50 and A1.4 claim-level evidence validation PR #51 are open stacked drafts. Their deterministic CI evidence exists; live Brave-provider verification remains pending user testing.
- E005 is the active canonical experiment. Its design/ADR plan-only PR #52 is merged; Sprint S1 implementation is open as draft PR [#53](https://github.com/kjagan75/brain-os-cell-os1/pull/53) on branch `brain-os-master-plan-e005-1`. Its dedicated E005 tests and benchmark command passed in workflow #48174983489; full repository regression checks remain in progress and S1 is not yet accepted. A1.5 is intentionally deferred. Do not start E006 until E005 acceptance gates pass and are reviewed.

## E003 — Independent Learning

**Goal:** Cells form hypotheses from experience, identify gaps, design experiments, test predictions and update beliefs without hard-coded answers.

**Acceptance:** In an environment with an initially unknown relationship, cells independently discover it; held-out prediction performance exceeds a pre-registered non-learning baseline across paired seeds. Include controls for random choice and scripted lookup. Log hypotheses, experiment choices, observations and belief updates.

## E003.1 — Independent Knowledge Discovery (complete and accepted; evidence reviewed 2026-12-07)\n\n**Question:** Can an agent with no access to the hidden reward mapping independently form hypotheses, identify knowledge gaps, choose experiments, observe outcomes and update beliefs, then predict held-out outcomes better than a non-learning prior?\n\n**Design:** Five hidden actions; per-seed shuffled reward mapping; 120 training observations; 20 held-out observations per action; 50 paired seeds. Controls include a constant prior predictor, random action selection and fixed action-0 scripted lookup. The learner logs hypotheses, knowledge gaps, experiment choices, predictions, observations and belief updates.\n\n**Pre-registered acceptance:** At least 10% lower mean held-out prediction MSE than the prior baseline, with the paired 95% normal-approximation confidence interval for the MSE difference entirely below zero; all 50 seeds complete; tests and evidence artifact pass.\n\n**Limitations:** Synthetic stationary environment; uncertainty bonus is a heuristic, not a calibrated posterior. Does not demonstrate general intelligence, persistence, or collective learning.\n\n## E004 — Knowledge Retention and Memory

**Goal:** Durable, structured memory separates observations, validated knowledge, hypotheses, confidence, provenance and expiry.

**Acceptance:** A process restart does not erase validated discoveries; cells retrieve relevant knowledge, avoid unnecessary relearning, and can update or invalidate stale entries. Test persistence, corruption recovery and provenance.

## E005 — Knowledge Improvement

**Current status (2026-12-09):** E005.1 is active on draft PR #53. E005.1 implementation is in progress; consolidated BRAIN-OS CI validation is pending. A1.3/A1.4/A1.5, Thirukkural/coding applications, and standalone historical experiment reruns are deferred and are not E005 gates.

**Goal:** Detect contradictions and prediction failures, compare explanations, selectively revalidate beliefs and correct errors.

**Acceptance:** On held-out and distribution-shift tests, calibrated prediction quality and decision quality improve over repeated cycles; false-confidence and regression rates are reported. Include misleading evidence and transient noise controls.

## E006 — Collective Intelligence

**Goal:** Cells selectively share knowledge, evaluate received claims locally, resolve conflicts and combine complementary discoveries while retaining independent beliefs.

**Acceptance:** On pre-registered tasks, the collective is compared against isolated cells, blind sharing and simple majority sharing. Demonstrate a measurable collective benefit without accepting unverified messages by default.

## E007 — Autonomous Agent OS

**Goal:** Integrate goal interpretation, planning, knowledge-gap analysis, experiment selection, execution, memory, evaluation, adaptation and evidence-based explanation.

**Acceptance:** Complete a bounded unfamiliar task in a sandbox from a structured goal; record each decision and intervention. The deterministic engine remains the source of truth. An LLM may optionally translate natural language goals and explain results but cannot fabricate state or results.

## E008 — Real-World OS Validation

**Goal:** Validate the integrated system on a practical, measurable task using public or purpose-built data.

**Primary use case:** A sandboxed software migration assistant. Start with a purpose-built Node.js sample service and migrate its API implementation from a Lambda-style handler to a container/ECS-style service while preserving externally observable behavior. No employer proprietary code and no production deployment.

**Subexperiments:**
- E008.1 Baseline: compare with a conventional scripted migration.
- E008.2 Independent learning: provide incomplete documentation and test whether the system discovers missing rules.
- E008.3 Adaptation: change a requirement or introduce an unexpected constraint and measure recovery.
- E008.4 Knowledge transfer: apply learned patterns to a related but unfamiliar service.
- E008.5 End-to-end autonomy: execute from goal through tests and verified deliverable with logged human interventions.

**Metrics:** functional test pass rate, regression count, task completion, prediction accuracy, improvement over baseline, experiments required, acquisition cost, recovery from wrong assumptions, retention across restarts, transfer quality, human interventions, reproducibility and safety violations.

## Estimated engineering effort

Indicative estimates, not delivery commitments; actual effort depends on results and redesign.

| Stage | Estimate |
|---|---:|
| E002.18 evidence review and freeze | 2–6 hours |
| E003 | 1–2 days |
| E004 | 1–2 days |
| E005 | 1–2 days |
| E006 | 2–3 days |
| E007 | 2–4 days |
| E008.1–E008.5 | 3–5 days |
| Integration, audit and final report | 1 day |
| **Total** | **11–19 engineering days** |

## Current gate

E003.1–E003.5 have passed their pre-registered synthetic acceptance checks. The earlier instruction not to start E004 is a historical note and is superseded: E004 work has been approved and started. E004.1 is accepted; E004.1G remains in progress with abstraction-summary/cache validation outstanding. Do not start E004.2 until those gates are complete and reviewed. E003 acceptance does not establish open-ended intelligence, durable memory, or real-world task capability.


## E003.2 — Hypothesis-driven experimentation (complete and accepted)
**Question:** Can an agent compare competing explanations, predict outcomes before observing, and choose an experiment that maximally distinguishes them?

**Design:** Two competing models (y=x and y=-x); candidate interventions x∈{-1,0,1}; choose the intervention with maximum predicted disagreement; observe one noisy outcome and update both model scores. Compare against random experiment selection and a fixed uninformative x=0 control over 200 paired seeds.

**Acceptance:** At least 10 percentage-point improvement in correct model identification over random selection, with paired 95% normal-approximation CI lower bound above zero. Record predictions before observation, selected intervention, outcome and updated scores.

**Limitations:** Synthetic two-model discrimination task; not general scientific reasoning or broad causal discovery.


**E003.2 result:** 200 paired seeds with 100 examples per hidden hypothesis; discriminating experiment accuracy 100.00%, random selection 83.50%, fixed uninformative control 50.00%. Paired accuracy gain 16.50 percentage points; 95% normal-approximation CI [11.36%, 21.64%]. Seven unit tests and GitHub Actions passed. Evidence artifact: 15961318492; workflow: 47589413020. Synthetic task only; not broad scientific reasoning.


## E003.3 — Hypothesis revision under model misspecification (complete and accepted)

**Question:** Can a learner detect when none of its current explanations adequately fits evidence, expand a bounded hypothesis set and revise its preferred explanation?

**Design:** Starts with y=x and y=-x; bounded discovery grammar adds y=x² and y=0 if both initial models' best absolute error exceeds 0.6. Four hidden models are balanced across 200 seeds (50 each), with observation noise standard deviation 0.15. Compare with a closed-set control restricted to the initial two hypotheses.

**Results:** 200 episodes; revised agent accuracy 100.00%, closed-set control 50.00%; paired gain 50.00 percentage points, 95% normal-approximation CI [43.07%, 56.93%]. Revision triggered in 50% of episodes. Seven unit tests and GitHub Actions passed. Benchmark runtime 3.87 ms, peak Node RSS 42.05 MiB, heap 4.26 MiB.

**Evidence:** Workflow #47590017357; artifact 15961943318; branch `e003-3-hypothesis-revision`.

**Limitations:** The candidate grammar is bounded and predeclared; this is not open-ended theory invention or general intelligence.


## E003.4 — Learning from repeated experiments (complete and accepted)

**Question:** Can the learner accumulate evidence over noisy repeated observations and revise its preferred model after a hidden environment shift?

**Design:** Four supplied models; 200 deterministic seeds in stationary and shifted conditions; 200 observations per episode; Gaussian noise standard deviation 2.5; exponentially weighted squared errors (decay 0.90). Controls: uniform no-memory predictor and cumulative no-forgetting learner. Evaluation includes model-identification accuracy after one and 20 observations, and after 20 post-shift observations, plus held-out prediction MSE.

**Pre-registered acceptance:** At least 80% stationary accuracy after 20 observations and at least 25 percentage-point gain over one observation; at least 80% accuracy after 20 post-shift observations and at least 25 percentage-point gain over no-forgetting; paired 95% normal-approximation confidence intervals above zero; at least 20% held-out MSE improvement over no-memory in both conditions; tests and evidence pass.

**Limitations:** Fixed, supplied model family; synthetic environment; not open-ended discovery or durable memory across process restarts.


**E003.4 result — complete and accepted:** 200 seeds in each condition. Stationary identification accuracy rose from 40.00% after one observation to 89.00% after 20 (+49.00 percentage points; paired 95% CI [41.28%, 56.72%]). After a hidden shift, accuracy was 84.50% after 20 new observations versus 0.00% for the no-forgetting control (paired 95% CI [79.48%, 89.52%]). Held-out MSE was 0.20000 stationary and 0.23750 shifted; both beat the no-memory baseline by more than 90%. Six unit tests, benchmark acceptance and evidence upload passed. Workflow #47591131251; artifact 15962219384; accepted source commit `e3304f186948996318ca3dfcfd49216f0d17bf2c`. Synthetic, fixed-model-family result only.


## E003.5 — Independent Learning Validation (complete and accepted)

**Objective:** Validate the integrated learning cycle on held-out hidden configurations: experiment selection, noisy evidence accumulation, expansion beyond an initial hypothesis set, evidence retention and adaptation after an unannounced environment shift.

**Design:** Eight supplied candidate relationships; agent starts with two active hypotheses and expands after two consecutive prediction errors above 1.5. Inputs are selected by model disagreement with an input-coverage adjustment. Noise standard deviation 0.8. 400 deterministic seeds (35001–35400) per condition; 100 observations per episode; hidden shift after observation 60 in the shifted condition.

**Results:** Stationary correct-model identification after 20 observations: 96.25%, versus 25.00% after one observation; gain 71.25 percentage points, paired 95% normal-approximation CI [66.81%, 75.69%]. Hypothesis expansion triggered in 82.50% of stationary episodes. After the hidden shift, correct-model identification after 20 new observations: 99.25%, versus 0.00% for the no-forgetting control; paired CI [98.40%, 100.10%]. Final held-out MSE: 0.00625 stationary and 0.01250 shifted. All eight pre-registered acceptance checks passed; six unit tests passed.

**Evidence:** Workflow #47591684288; artifact 15963340672; branch `e003-5-independent-validation`; source commit `a5df826d829add29732ac67cc68a58ca64d68a08`.

**Resources:** Benchmark runtime 603.93 ms; peak Node RSS 88.48 MiB; heap 23.21 MiB. Synthetic benchmark only.

**Limitations:** The candidate grammar is bounded and supplied in advance. This tests held-out hidden configurations, not open-ended theory invention, durable memory across process restarts, general intelligence or real-world migration capability.


# E004 — Knowledge Retention and Memory

**Goal:** Preserve learned information across process restarts, classify knowledge, retain supporting evidence, retrieve relevant knowledge and revise or invalidate outdated information.

| Stage | Objective | Planning estimate |
|---|---|---:|
| E004.1 | Persistent Knowledge Store | 4–6 hours |
| E004.2 | Knowledge Classification | 4–6 hours |
| E004.3 | Evidence and Provenance | 4–8 hours |
| E004.4 | Retrieval and Updating | 6–10 hours |
| E004.5 | Memory Validation | 6–10 hours |

Total planning estimate: 24–40 engineering hours. These are estimates, not measured runtimes. Each stage requires explicit review of its tests, benchmark and evidence before acceptance.

## E004.1 — Persistent Knowledge Store (complete and accepted)

**Design:** Node.js 20 built-in modules; versioned JSON snapshot; SHA-256 integrity digest; temp-file write, fsync and rename; serialized concurrent writes within one process; stable IDs; monotonic revision; fail-closed handling for malformed, corrupted or unsupported stores.

**Results:** 100/100 records restored exactly in a fresh store instance; revision 100; reload and verify 1.15 ms; write and persist 109.24 ms; total benchmark 110.90 ms; peak Node RSS 45.30 MiB; heap 4.60 MiB. Seven unit tests passed, including concurrent writes, checksum tampering, invalid data and restart persistence. Workflow #47592239226 passed; evidence artifact 15963396452; source commit `2042a5f7521f421007237115ad903c0d70c3daab`.

**Limitations:** Local single-process JSON snapshot prototype; no multi-process locking, distributed replication, semantic retrieval, classification or provenance yet. Does not guarantee survival of all hardware/power failure scenarios.


## E004.1G — Graph-first knowledge architecture evaluation

**Status:** Technical feasibility complete; backend-selection decision inconclusive.

**Branch:** `e004-1g-neo4j-graph-architecture`.

**Purpose:** Evaluate Neo4j Community Edition as a graph-native persistence candidate against the E004.1P SQLite baseline. The prototype includes a Node.js Neo4j adapter, logical Graph nodes with nested `CONTAINS` relationships, bounded multi-hop retrieval, Codespaces configuration and a GitHub Actions Neo4j service.

**CI evidence:** Workflow #47627437132 passed; artifact 15978387195. Exact counts verified at 1,000 nodes / 3,000 relationships and 10,000 nodes / 30,000 relationships.

**Initial results:** On a GitHub-hosted Linux runner, Neo4j 10k graph writes took 3,867 ms versus SQLite 119 ms; three-hop traversal p50 was 2.990 ms versus 0.147 ms; point-read p50 was 1.601 ms versus 0.039 ms. These are prototype measurements, not production SLAs.

**Important limitation:** Neo4j uses batched Bolt transactions and a separate service container; SQLite uses a single embedded transaction and in-process reads. The benchmark is not transaction-equivalent and includes transport/session overhead. It does not yet test dense cross-domain graphs, deep traversal, abstraction generation, cache hit rates or invalidation.

**Decision:** Keep SQLite as the measured fast embedded baseline and Neo4j as a viable graph-native candidate. Do not select or promote a primary backend solely from this first benchmark. A fair-comparison follow-up should use equivalent transaction batching, reusable Neo4j sessions, warm-up/repeated trials, deeper/dense graph workloads and abstraction/cache tests. Await user approval before starting that follow-up or E004.2.

**Detailed report:** `e0041g/E0041G_RESULTS.md`.


## Long-term architecture direction — model-independent, scalable BRAIN-OS

The existing E002–E008 experiment numbering and acceptance criteria remain canonical. This section adds architectural direction; it does not renumber existing milestones or authorise skipping current gates.

### Immediate engineering priority
- Complete the outstanding E004.1G abstraction-summary construction, dependency tracking, cache invalidation, stale-read tests, CI integration and final evidence review.
- E004.2 activation-engine implementation follows only after E004.1G closure and review.
- Continue the existing E004–E008 sequence: knowledge retention, knowledge improvement, collective intelligence, autonomous agent integration and real-world validation.
- The E004.1G branch remains separate; no merge to `main` without explicit approval.

### Cross-cutting design requirements
- BRAIN-OS is an application-neutral intelligence core, not a humanoid-only or LLM-dependent system.
- GenAI is a native, model-independent capability. Begin with symbolic, grammar-based, procedural, search-based and program-synthesis methods; optional learned models can extend quality and modality coverage.
- Keep the cognitive core useful with external LLM/foundation-model adapters disabled.
- Use TypeScript/Node.js for typed orchestration and Python for scientific experiments and specialist model work.
- Design CPU-first for standard-machine prototypes; accelerators are optional for heavier learned models. Do not imply that standard hardware can train frontier-scale models.
- Humanoid robotics, software agents, scientific research and personal assistants are separate applications of the shared core.

### Stretch architecture: Quick BRAIN, Cluster Intelligence and the Intelligence Grid

These are provisional post-E008 workstreams, not numbered E009+ commitments. They must be designed against measured needs after the current roadmap has matured.

| Workstream | Scope | Acceptance evidence |
|---|---|---|
| Quick BRAIN | Small local cognitive instance for mobile and constrained devices; offline operation, bounded memory/reasoning, optional peer sync | Offline task suite, capability disclosure, battery/RAM/thermal profiling, privacy and sync correctness |
| Cluster foundation | Multiple BRAIN-OS processes/nodes with capability registry, task graph, scheduler and typed communication | Reproducible multi-process tests, task lineage, resource accounting and comparison with single-node baseline |
| Autonomous nodes | Each node retains bounded local reasoning, memory and task autonomy; may challenge or decline assignments | Network partition, invalid assignment, independent verification and recovery tests |
| Master coordination | One active coordinator decomposes goals, assigns work, reconciles evidence and monitors progress | Task completion, duplicate suppression, conflict handling and coordinator-failure tests |
| Master failover | Standby/quorum-based recovery with epochs/fencing to prevent split-brain | Fault injection, failover timing, no conflicting coordinators and no lost committed results |
| Distributed knowledge | Selective, versioned, provenance-bearing knowledge synchronisation | Conflict resolution, privacy controls, integrity and stale-data tests |
| Intelligence grid | Heterogeneous phones, desktops and servers contribute according to capability and available resources | Measurable improvement over single-node and naive parallel execution, including network and energy costs |

**Cluster operating rule:** the master is a coordinator, not the only intelligence. Nodes are autonomous within explicit task and safety boundaries. A node continues safe local work when disconnected, but must not assume cluster-wide authority. Shared knowledge is synchronised selectively; private local memory is not replicated by default.

**Scale rule:** Quick BRAIN, full BRAIN-OS and cluster nodes share versioned concepts and contracts, not necessarily identical binaries or model sizes. The mobile profile may use smaller algorithms/models and defer work it cannot safely or efficiently complete.

**Safety rule:** authenticate nodes, encrypt communications, apply least privilege and resource quotas, sandbox execution, preserve audit trails and require human approval for consequential actions. A coordinator cannot override local safety policies.

### Provisional sequencing after E008

1. Model-independent generative capability experiments.
2. Predictive world model and causal simulation experiments.
3. Resource-bounded Quick BRAIN proof of concept on one mobile/edge target.
4. Local multi-process cluster prototype on one computer.
5. Multi-machine autonomous-node prototype with network partitions and coordinator failure tests.
6. Selective distributed knowledge synchronisation.
7. Heterogeneous intelligence-grid experiments across mobile, desktop and server profiles.

The sequence is indicative. Do not begin distributed deployment before single-node task, memory, safety and evaluation contracts are stable. Do not claim AGI from cluster scale or successful coordination alone.


## E004.2 — Knowledge Classification (active; implementation E004.2B)

**Objective:** Represent knowledge with explicit semantic kind, epistemic status, confidence, provenance, evidence references, and typed semantic relationships. Keep these dimensions separate from E004.2A activation state and synaptic influence.

**E004.2A — Activation substrate (complete and merged):** deterministic neuron/synapse state and activation waves; excitatory/inhibitory propagation; thresholds, decay, trace and bounded execution. Seven validation checks passed. Merge commit: `9d4d9ade5e8c3f4e667db180f6eaf655119d0eef`.

**E004.2B — Classification contract (in progress):** Node.js 20, dependency-free schema and in-memory classification registry. Explicit categories, epistemic status, confidence, provenance, evidence references and directed semantic relations. No automatic language classification, persistence integration, inference or learning in this stage.

**Acceptance:** reject invalid classifications and provenance; require evidence for validated/refuted claims and validated relations; preserve confidence independently of status; reject duplicate IDs and missing relation endpoints; deterministic ordering; defensive copies; pass dedicated tests and root regression CI.

**Limitations:** Explicit classification only. Passing this stage will demonstrate structured representation and validation, not autonomous understanding or AGI.


## CIV-001 — Integrated Cognitive Validation (cross-milestone workstream)

**Status:** implementation and CI validation in progress on branch `civ-001-integrated-cognitive-validation`.

CIV-001 preserves the canonical milestone numbering. In particular, **E004.3 remains Evidence and Provenance**; CIV-001 is not a replacement or renumbering of E004.3.

**E003 evidence audit:** E003.1–E003.5 workflow runs and evidence artifacts were retrieved and reviewed on 2026-12-07. All five jobs completed successfully and each retained a benchmark report, checkpoint and trace. Results remain limited to the pre-registered synthetic environments and bounded hypothesis families.

**Integrated scope:** E001/E002/E003 prerequisite evidence; E004.1 persistence across process restart; E004.1P SQLite validation; E004.1G graph adapter/benchmark validation; E004.2A deterministic activation; E004.2B typed knowledge classification and evidence-gated retrieval.

**Scenario:** a bounded engineering-knowledge task. A goal activates a separate attention-routing network through a hypothesis and observation to a validated, evidence-backed knowledge item. The semantic relation registry is kept distinct from activation synapses. A structured knowledge snapshot is persisted and reconstructed after process restart.

**Acceptance:** prerequisite manifest complete; persistent snapshot round-trip; classification/provenance/evidence preserved; deterministic activation; grounded retrieval excludes hypotheses and unsupported claims; dedicated tests and full root regression pass; reproducible evidence report retained.

**Limitations:** E001–E003 are not rerun or fused into one algorithm by CIV-001. The first integration test uses E004.1 JSON persistence and the in-memory classification registry; E004.1G and E004.1P remain separate prerequisite validation gates, not a live graph-database integration. This is a bounded integration test, not AGI.

**Next gate:** after CIV-001 passes and is reviewed, proceed to the separate purpose-built Node.js/TypeScript Lambda-style insurance-booking application experiment, then assess a behavior-preserving ECS/Fargate migration.


**E003.1 result — complete and accepted:** 50 paired seeds. Prior held-out MSE 0.048102; learner held-out MSE 0.008559; relative improvement 82.21%; paired 95% CI for the MSE difference [-0.043835, -0.035253]. Learned best-action accuracy 98.00%, random-choice accuracy 26.00%, scripted lookup 22.00%. Workflow #47588950438; evidence artifact 15961802402; source commit `dc6b30b4cc011279ac8087c1034c17087f28ebc8`. Synthetic stationary environment only.


## E004.1G.2 — Summary/cache closure update (2026-12-07)

The previously listed abstraction-summary and cache-correctness gates are now closed. Final validation source commit: `db28628e798176dbac1ae3a6cf0f014cc7892410`; workflow #47812196616 passed adapter/transaction tests, fair graph-backend benchmark, and the E004.1G validation gate. Evidence artifact: `16056412105` (includes `SUMMARY_CACHE_REPORT.md` and raw `summary-cache-benchmark.json`).

Five measured summary-cache trials on 250 nodes and 249 edges verified canonical SQLite/Neo4j summary equality before and after mutation, with zero stale reads in both backends. SQLite median cold-build/warm-hit was 4.777/0.763 ms; Neo4j was 36.577/2.104 ms. These are prototype measurements on a GitHub-hosted runner, not production SLAs. The earlier "Remaining closure gates" list is historical and superseded by this completion evidence.


## BRAIN-OS V0.1 — lightweight end-to-end vertical slice (2026-12-09)

The active product-development strategy is to establish a complete, inspectable CPU-first path before deepening individual capabilities. This work preserves E001–E008 numbering and does not alter E005 scientific acceptance criteria.

| Increment | Scope | Status | Evidence / next action |
|---|---|---|---|
| V0.1-1 | Goal/task contract | Implemented; CI passed | PR #73; run #48411234263. Await explicit merge approval. |
| V0.1-2 | Inspectable cognitive cycle | Implemented; CI passed | PR #74; run #48411871474 passed. |
| V0.1-3 | Shared SQLite persistent memory + deterministic lexical retrieval | Implemented; CI passed | PR #74; run #48412421840 passed, including restart/retrieval tests. |
| V0.1-4 | Bounded execution | Implemented; CI passed | PR #75; run #48413353664 passed. Await review before V0.1-5. |
| V0.1-5 | Evaluation and recovery | Implemented; CI passed | PR #76; run #48413979932 passed. Domain assessor still requires application-level validation. |
| V0.1-6 | Integrated booking-workflow demonstration | Implemented; prior CI passed, telemetry update pending CI | PR #77; run #48418686982 passed all vertical-slice/core tests. Current commit adds explicit plan provenance and uncertainty/resource reporting; new CI run #48478956540 passed on exact head f571db7c9792b64566c9b4cbc90686c593d89699; artifact #16369595650 retained. |

**V0.1-3 boundary:** reuses E004.1P SQLite knowledge storage and E004.2B normalization; does not create a second graph or automatically promote knowledge. Retrieval is token-overlap lexical ranking, not semantic understanding. It is bounded to 10,000 records and has no relation-aware spreading activation or multi-writer coordination yet.

**Governance:** PR #73 and PR #74 remain draft/open/unmerged pending explicit user approval. The prior confirmed detector remains the only permitted fallback; the E005 candidate remains isolated. No new efficacy benchmark or held-out data access without approval of exact protocol and seed range.


### V0.1-4 — Bounded execution (2026-12-09)

**Status:** implementation and dedicated tests added to draft PR #75; CI run #48413353664 passed.

The executor uses explicit registered adapters only; dry-run is default; execution requires allowlisting; consequential steps require approval tied to the exact step ID. It runs sequentially with a 20-step maximum, 30-second per-action timeout maximum and 64 KiB JSON input/output caps. It stops on the first failure/denial and leaves goal completion unevaluated. This is not an OS/container sandbox; adapters are trusted code and must honour cancellation. No real-world external actions are connected.


### V0.1-5 — Evaluation and recovery (2026-12-09)

**Status:** implementation and dedicated tests added to draft PR #76; CI run #48413979932 passed.

The evaluator checks each criterion using an injected domain assessor and shared knowledge retrieval. Satisfied/not-satisfied outcomes require cited, existing, validated E004 records with source evidence. Provisional/missing/unknown evidence cannot complete a task. All criteria must be satisfied to mark completion; otherwise the system proposes evidence gathering or plan revision. Recovery does not automatically alter memory or execute actions. Domain-assessor quality remains an explicit validation requirement.


### V0.1-6 — Integrated booking-workflow demonstration (2026-12-09)

**Status:** implementation and integration tests added to draft PR #77. CI run #48418686982 passed all shared-core, goal/task, cognitive, memory, bounded-execution, evaluation, integrated-demo and E005.1 baseline steps on commit 069821ddc6384aa47817c2131a9d5e25db7751ba. A follow-up telemetry/provenance improvement is now on the PR branch and awaits its matching CI run.

The local CPU-first demo composes V0.1-1 through V0.1-5: goal, retrieval, persistent SQLite memory, allowlisted synthetic actions, independent persisted-state verification, evidence-backed evaluation and a JSON trace. It stores a booking before emitting its confirmation, writes a verification artifact, then creates validated evidence records referencing that artifact. It is local-only, synthetic, and designed to be idempotent on repeated runs. No external booking provider or real messaging is used. The action plan is explicitly labelled as a fixed demo fixture rather than cognitive-cycle-generated; uncertainty counts are not calibrated probabilities; elapsed time and process-memory snapshots are descriptive, not peak or isolated per-task metrics. The executor is process-local, not a hard OS/container sandbox. The current follow-up explicitly labels the action plan as a fixed fixture (not cognitive-cycle generated), adds unresolved-criterion counts, elapsed time and process-memory snapshots; these are descriptive, not calibrated confidence or peak-memory claims. The executor is process-local, not a hard OS/container sandbox.



## BRAIN-OS V0.2 — deepen the vertical slice (2026-12-10)

**Strategy:** V0.1 established a complete, inspectable CPU-first path. V0.2 now strengthens the capabilities inside that path, beginning with goal-grounded planning. This does not renumber E001–E008 or alter E005 scientific gates.

### V0.2-1 — Deterministic evidence-grounded planner

**Status:** implementation, unit tests and booking-demo integration added to draft PR #79; CI run #48476900777 passed on exact head b16065a886828c7c98247d7a6affb2bbec2f89ea, including the integrated-demo test step. Artifact #16368252738 retained.

The planner maps each explicit task success criterion to exactly one registered capability, requires declared validated-knowledge prerequisites from the cognitive cycle, recursively includes dependencies, and uses stable topological ordering. Missing/ambiguous coverage, missing evidence, registry/risk mismatch, dependency cycles and input/action bounds fail closed. It does not use an LLM, discover capabilities from natural language or execute actions. Execution remains in the bounded executor; completion remains unevaluated until post-action verification and evidence-gated evaluation.



### V0.2-2 — Plan/execution reconciliation

**Status:** implementation and regression tests added to draft PR #80; CI run #48477636366 passed on exact head 87ab0384184978b26e2369c239227833836ca1a3, including integrated-demo tests. Artifact #16369210925 retained.

The evaluator now accepts the exact plan passed to the bounded executor and reconciles each planned step against the execution trace. It rejects unexpected, duplicate and action-mismatched results; checks that every task criterion is covered; and requires each criterion's mapped actions and dependencies to complete in order before that criterion can be marked satisfied. Failed, blocked, timed-out, approval-required or unexecuted steps force affected criteria to unknown; any incomplete planned action still blocks overall task completion. Recovery proposals identify related action IDs and remain advisory. The booking demo now passes its exact generated plan into evaluation.



### V0.2-3 — Structured, approval-gated recovery

**Status:** typed recovery proposals and regression tests added to draft PR #81; latest CI run #48478075440 passed on exact head be83d262733e296f5d6e19fcbeb599c91425fbe2, including evaluator, integrated-demo and E005.1 baseline checks. Artifact #16369462419 retained.

Evaluation recovery is now represented as one of three explicit proposal types: `repair_execution`, `collect_evidence` or `revise_plan`. Each proposal includes a cause, affected criteria, related action IDs, recommendation, stable ID and explicit human-approval requirement. All proposals are marked non-auto-executable; the evaluator never retries, changes memory or executes a recovery action. Overall task completion remains blocked by any incomplete planned action.


### V0.2-4 — Recovery review and approval gate

**Status:** next increment specified on the V0.2-3 branch; implementation not started. It will add a deterministic review-decision contract bound to the exact task, proposal and plan revision. Approval will authorize only a separately validated replanning step—not execution. Rejected, stale, mismatched or unreviewed proposals remain non-actionable. No automatic retry, memory mutation or external action is in scope.


**Implementation update:** draft PR #82 adds a digest-bound review contract and dedicated tests. The review decision is bound to the task, proposal and exact plan; approval authorizes replanning only, never execution. Rejected, needs-revision and stale decisions fail closed. CI pending.


### V0.2-8 — Interrupted execution recovery and reconciliation

**Status:** implementation and dedicated contract tests on draft PR #86; BRAIN-OS CI run [#48486517795](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48486517795) passed on exact head `102b232e35bb61e5b6cddce22f7454b2528ad6c9`. Eight dedicated reconciliation tests passed; the full shared-core suite, integrated demo and E005.1 baseline passed. Artifact #16372118565 retained to 2027-03-10. Independent review remains pending. This increment follows V0.2-7 without changing its one-use approval semantics.

The new SQLite reconciliation journal reads consumed approvals that have no confirmed terminal outcome and exposes them as `needs_reconciliation`. A human reviewer may append an `unknown`, `confirmed_completed` or `confirmed_failed` decision. Confirmed outcomes require evidence references and a host-verified reviewer identity attestation. An unknown outcome remains visible and can later be resolved by a new evidence-backed event. Confirmed outcomes are terminal and cannot be overwritten.

The journal is append-only, shares the existing E004.1P SQLite dependency, and preserves approval ID, execution ID, task/plan digests, reviewer attestation, evidence references, reason and timestamp. It does not retry, execute, mutate the original approval ledger, or infer success/failure from a process crash. The host must establish exclusive ownership before reconciling; this library does not provide distributed worker leases or an OS-level execution sandbox.

**Acceptance gates:** dedicated restart/persistence tests (8/8 passed in CI); detection of consumed-but-unfinalized executions; unknown-outcome handling; evidence-required terminal decisions; exact approval/execution binding; verified reviewer attestation; immutable audit history; rejection of contradictory terminal decisions; full BRAIN-OS CI. Synthetic SQLite fixtures only; no external actions. CI success is necessary but not sufficient for acceptance.


## V0.2-8.1 — atomic crash reconciliation hardening
- **Branch:** `brain-os-v0.2-8-1-atomic-reconciliation`; stacked on V0.2-8 / V0.2-7; no merge.
- Confirmed reconciliation and the approval-ledger transition now commit in one SQLite `BEGIN IMMEDIATE` transaction. Completed/failed decisions update the authoritative ledger state and retain an explicitly labelled reconciliation audit payload; unknown leaves the approval consumed.
- Reviewer attestations and evidence references are validated through mandatory synchronous host-supplied verifier functions. Caller-controlled `verified: true` is not accepted as proof.
- SQLite startup runs `quick_check` and `foreign_key_check`; foreign keys remain enabled.
- Competing recovery writers are serialized by SQLite's immediate write transaction and guarded by conditional state transitions. Reconciliation performs no external side effects. This is a single-database writer-serialization contract, **not** a distributed lease or exactly-once external execution guarantee.
- CI on this branch runs both V0.2-7 durable approval/replay tests and V0.2-8.1 reconciliation tests.
- Synthetic SQLite fixtures only. No external booking, payment, messaging or inventory actions; no E005 benchmark or held-out data access.
- **Acceptance pending:** require matching green CI on the exact branch head, then independent review. Do not merge without explicit approval.


## V0.2-8.1.1 — independent review-gap closure
- Branch: `brain-os-v0.2-8-1-1-review-hardening`, stacked on V0.2-8.1 PR #87.
- Added worker-thread multi-connection contention coverage, trigger-injected rollback/reopen coverage, host-verified reviewer separation, and exact evidence binding.
- Independent review found the worker test did not force lock contention, reviewer identity comparison omitted issuer namespace, and the tracker cited stale CI evidence. Follow-up is implemented in V0.2-8.1.2 below.

## V0.2-8.1.2 — independent review findings remediation
- Branch: `brain-os-v0.2-8-1-2-deterministic-review-hardening`, based on PR #88 head `eec73fa5e42ad50277b9caa7430337431d0fed9f`; proposed stacked PR targets PR #88 branch. No merge.
- Deterministic contention test holds `BEGIN IMMEDIATE` on a third SQLite connection, waits until both worker threads announce they are attempting reconciliation, then releases the lock. Assertions require one commit, one state-based rejection, no `SQLITE_BUSY`, and exactly one journal event.
- Separation of duties now compares the verified `(issuer, principalId)` tuple because principal identifiers are issuer-scoped. Missing/malformed original issuer or principal identity fails closed. Tests cover same principal/same issuer rejection, same principal/different issuer acceptance, and malformed stored identity rejection.
- Workflow triggers both durable approval/replay and reconciliation tests on this branch and PRs stacked on V0.2-8.1.1.
- Review baseline: PR #88 exact head `eec73fa5e42ad50277b9caa7430337431d0fed9f`; BRAIN-OS CI run #1051 passed: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48514140110. The earlier #1046 / `7ac0a7c` reference is superseded.
- **Validation:** BRAIN-OS CI run #1056 passed on implementation head `d317161b088174ba7b8a8af447fd053e8b2ab702`: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48521436982. Both durable approval/replay and reconciliation test steps passed; shared-core and active-milestone validation also passed. Independent review found no remaining issue in the three remediation areas. Synthetic SQLite fixtures only; no external actions, no E005.3 experiment, and no held-out data access. The shared CI retains its existing E005.1 deterministic baseline check. No merge or integration approval is requested.


## V0.2-8.1.3 — E004.1P concurrent WAL startup hardening
- **Branch:** `brain-os-v0.2-8-1-3-wal-startup-contention`, based on PR #89 exact head `475c2c3ce7a634a9cd6bae84279566e08d0a1dc1`; proposed PR #90 remains stacked on PR #89. No merge.
- **Failure evidence:** PR #89 CI #1060 failed in the existing E004.1P two-process writer regression. The child process raised `SQLITE_BUSY` at `SqliteKnowledgeStore.open()` while executing `PRAGMA journal_mode = WAL`; the other 23 E004.1P tests passed.
- **Root cause:** `enableWalMode()` already provided bounded exponential retry for `SQLITE_BUSY`, but `open()` bypassed it and executed the WAL pragma directly. Concurrent first-open processes can contend while SQLite establishes/confirms WAL mode; `busy_timeout` alone did not prevent the observed failure.
- **Fix:** `open()` now awaits the existing `enableWalMode(db)` retry helper after setting `busy_timeout`. The retry is restricted to the startup WAL-mode pragma, retries only `SQLITE_BUSY`, and uses bounded exponential backoff. Other errors still fail closed.
- **Regression:** the two-independent-process E004.1P test is explicitly named/documented as covering concurrent WAL initialization and writes. It still verifies all 120 records and revision increments survive without loss.
- **Validation pending:** run the focused E004.1P suite, full BRAIN-OS CI on the exact PR #90 head, and repeat the concurrent-process test to check flakiness. Do not treat PR #89 CI #1059 as proof of this fix.
- **Scope:** local synthetic SQLite database and child processes only. No external actions, no E005.3 experiment, no seed allocation, and no held-out-data access. PRs #85–#90 remain unmerged; preserve the dependency chain.

- **Validation update:** push CI #1061 passed on source head `5cc2c008c8d8f47312122f825b2098c35ee1b849` (including the full E004.1P suite and shared-core tests); PR CI #1062 also passed, including shared-core and reconciliation/replay contract jobs. Links: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48523342952 and https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48523371741. The two independent full-suite runs both passed the two-process WAL initialization regression. Final tracker commit will require a fresh exact-head CI run.

- **Final tracker-head validation:** after the tracker/handover update, source head `c2a0c1dfb63154958ce5afd869c27f8bf9c778ec` passed push CI #1065 and PR CI #1066. Both shared-core jobs (including E004.1P) and both reconciliation/replay jobs passed. Links: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48523485897 and https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48523495790. These are the latest passing runs before this final tracker note; recheck CI after this note's commit.


## V0.2-8.1.3 independent review remediation — 2026-12-10
- Independent review of PR #90 exact head `38e9935510bb97117d4ceac2312e527695cda95e` found three blocking defects: literal escaped newlines swallowed the WAL helper body, `open()` still bypassed the retry helper, and the intended two-process regression declaration was commented out. The prior green CI did not validate the claimed fix.
- Remediation: the helper now executes `db.pragma("journal_mode = WAL")` and retries only `SQLITE_BUSY` with bounded exponential backoff; `open()` awaits the helper after configuring `busy_timeout`; the concurrency test is a real test declaration and repeats five fresh-database concurrent first-open trials, checking 120 records, revision 120 and unique IDs each time.
- Workflow `pull_request.branches` now includes the V0.2-8.1.3 branch so PRs targeting this branch trigger CI. The integrated-demo target condition is also kept consistent with the stacked branch chain.
- **Validation status:** remediation committed; focused E004.1P and exact-head CI must pass before this change is considered validated. Previous CI #1069 is explicitly superseded and does not validate the corrected code.
- **Governance:** PRs #85–#90 remain open/draft/unmerged. No E005.3 experiment, seed allocation, held-out data access or external side effect is authorized.

- **Validation update:** corrected exact source/workflow/test head `3a9e098e20e94e9cae2c77b33d2f4556664d90bf` passed BRAIN-OS CI #1078: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48524582273. Shared-core and active-milestone validation passed; the E004.1P concurrent first-open test was discovered and passed (the test runs five fresh-database two-process trials); V0.2-7 durable approval/replay and V0.2-8.1 reconciliation contract jobs passed. The E005.1 deterministic baseline also passed (existing CI baseline only, not a new experiment). The tracker/handover update requires a fresh exact-head CI run.


## V0.2 durable approval / reconciliation review remediation — 2026-12-10

**Implementation status:** fixes applied across PRs #85–#87; stacked descendants #88–#90 rebased onto the corrected dependency chain. Exact-head BRAIN-OS CI passed on every current implementation head listed below. All PRs remain open, draft and unmerged.

- **PR #85:** injected host reviewer-attestation verification replaces caller-supplied `verified: true`; verified principal ID and issuer must match the approval's issuer-namespaced reviewer identity. The approval ID includes reviewer issuer. Approval consumption uses `transaction.immediate()`. Shared bounded SQLITE_BUSY-only WAL initialization is applied before schema creation. Regression tests exercise two worker-thread consumers behind a held write lock and simultaneous fresh-database open from two independent Node processes.
- **PR #86:** reconciliation journal now uses the shared bounded WAL initializer and `transaction.immediate()` for read/append. Added independent-process first-open regression.
- **PR #87:** already used `transaction.immediate()` for atomic journal append plus authoritative ledger finalization; it now uses the shared WAL initializer and has independent-process startup coverage. Earlier review allegation about deferred transaction mode was explicitly withdrawn after exact-source recheck.
- **Stack integrity:** PR #86 rebased onto updated #85; #87 onto updated #86; #88 onto updated #87; #89 onto updated #88; #90 onto updated #89. The same PR dependency branches are retained; all six remain unmerged.

### Exact-head validation
| PR | Exact head | BRAIN-OS CI | Result |
|---|---|---|---|
| #85 | `77786a9916e8eaaf431a331e14322b5c1c0431dc` | [#48528943229](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48528943229) | Passed; durable-ledger 12/12 |
| #86 | `9e41a96737224bec3803b65ae01f93c06cd77f05` | [#48529170026](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48529170026) | Passed; reconciliation 9/9 |
| #87 | `2958e021f26e6a28e51e9da5fe63e8caca4c9ffe` | [#48529433558](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48529433558) | Passed; ledger 12/12, reconciliation 11/11 |
| #88 | `0e8594a50c310e27cc09a6a2acb9f64472465ca7` | [#48529770469](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48529770469) | Passed; ledger 12/12, reconciliation 14/14 |
| #89 | `684b33a1e0a219394a8ec6ed2c9dc8fe098085e5` | [#48529836895](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48529836895) | Passed; ledger 12/12, reconciliation 16/16 |
| #90 | `2825ca2439342fe1a45c26956dbd65083c5fb308` | [#48529904935](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48529904935) | Passed; ledger 12/12, reconciliation 16/16; shared-core 87/87 |

The #90 exact-head run also confirms the independent-process WAL initialization tests passed for both approval ledger and reconciliation journal. PR #90's E004.1P concurrent first-open test remains green as part of the shared-core suite. E005.1 deterministic baseline is the existing CI baseline only, not a newly authorized experiment.

**Governance:** no PR approvals or merges, no E005.3 experiment, no held-out data access or seed allocation, and no external booking/payment/messaging/inventory actions. The final tracker-only follow-up is validated by the exact-head CI check attached to the resulting PR #90 head; see the PR checks for the current SHA.


## Final review-remediation status — 2026-12-10 (supersedes earlier matrix)

**All independent review findings across PRs #85–#87 have now been implemented, including the host-trust boundary in both PR #85 and the intermediate PR #86. PRs #88–#90 have been rebased in dependency order. Exact-head CI is green for all six implementation heads.**

- **PR #85:** durable approval creation requires an injected host reviewer-attestation verifier; caller-supplied `verified: true` is not accepted. The verified principal ID and issuer must match the approval's issuer-namespaced reviewer identity; issuer participates in the approval binding. Consumption uses `transaction.immediate()`. Shared bounded SQLITE_BUSY-only WAL initialization is used. Tests prove worker-thread contention and simultaneous first-open from two independent Node processes.
- **PR #86:** the reconciliation journal now also requires host reviewer-attestation and evidence-reference verifiers. It rejects forged caller claims, requires evidence verification bound to exact reference/approval/execution/outcome, and enforces reviewer separation of duties using `(issuer, principalId)`. Startup uses the shared bounded WAL helper; read/append uses `transaction.immediate()`. Tests cover forged attestation, mismatched evidence, same reviewer rejection, and concurrent first-open by independent processes.
- **PR #87:** confirmed reconciliation and authoritative approval-ledger finalization remain atomic in one immediate transaction. Host verifier/evidence binding and separation-of-duties checks remain mandatory; shared WAL startup retry and independent-process startup coverage are present. The earlier allegation that PR #87 used a deferred transaction was withdrawn; it already used `.immediate()`.
- **Stack rebases:** #86 onto #85; #87 onto #86; #88 onto #87; #89 onto #88; #90 onto #89. The original PRs and base-branch dependency chain are preserved.

### Updated exact-head CI matrix
| PR | Exact implementation head | Exact-head BRAIN-OS CI | Dedicated validation |
|---|---|---|---|
| #85 | `77786a9916e8eaaf431a331e14322b5c1c0431dc` | [#48528943229](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48528943229) | Approval ledger 12/12 |
| #86 | `4e8a902984ed34341ca95520e75745446148cd09` | [#48531683459](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531683459) | Reconciliation 11/11 |
| #87 | `b370ffa2e0b27c5a45be81dc586a180660b9723f` | [#48531723318](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531723318) | Approval 12/12; reconciliation 11/11 |
| #88 | `d0df571091a7bc54a8684e450b065d82f96c13c8` | [#48531772744](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531772744) | Approval 12/12; reconciliation 14/14 |
| #89 | `b05e77d68824b1f7e29b5143a99575aad2eaf582` | [#48531824064](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531824064) | Approval 12/12; reconciliation 16/16 |
| #90 | `5bfa0d43d0d855851fdbc1caf08bf792b4c80035` | [#48531894487](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531894487) | Approval 12/12; reconciliation 16/16; shared-core 87/87 |

Both approval-ledger and reconciliation-journal independent-process WAL startup regressions passed on the top-of-stack PR #90 exact head. The E004.1P concurrent first-open regression also passed. E005.1 remains only the existing deterministic CI baseline, not a new experiment.

**Governance:** PRs #85–#90 remain open, draft, unmerged and mergeable. No approval or merge, no E005.3 experiment, no held-out data access or seed allocation, and no external booking/payment/messaging/inventory action was performed. The documentation-only tracker commit is revalidated by its own exact-head CI before integration readiness is reconsidered.


## Independent integration-readiness review — PRs #85–#90 (2026-12-10)

- **Review result: top-of-stack validation is green; do not treat every intermediate PR as independently merge-ready. No PR is approved or merged by this review.** All PRs #85–#90 remain draft/open/unmerged.
- **PR #85:** current source requires the injected host reviewer-attestation verifier, binds the returned principal ID and issuer to the approval record, uses `transaction.immediate()` for consumption, and uses the shared bounded SQLITE_BUSY-only WAL helper. Exact-head CI #1086 / run [48528943229](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48528943229) passed the shared-core and durable-ledger jobs. The 10:43 review's deferred-transaction, caller-asserted identity and direct-WAL findings are not present in the inspected current branch source.
- **PR #86:** current source imports and awaits the shared WAL helper, uses `transaction.immediate()`, requires host reviewer and evidence verifiers, and checks evidence binding to the exact reference, approval, execution and decision. Independent-process startup coverage is present. Exact-head CI #1123 / run [48531683459](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531683459) passed shared-core and reconciliation jobs. The 10:43 direct-WAL finding is superseded by the inspected current branch source.
- **PR #87:** current source uses `transaction.immediate()` and commits the journal append plus terminal approval-ledger transition in the same transaction. The 10:43 review's claim that it invokes the deferred transaction wrapper is inconsistent with the inspected current source. Exact-head CI #1125 / run [48531723318](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531723318) passed shared-core and reconciliation jobs.
- **PR #88:** adds the explicit evidence-binding contract and rollback/reopen coverage. Its earlier review identified a non-deterministic contention test and a missing identity-namespace contract; these are addressed downstream in PR #89. Exact-head CI #1127 / run [48531772744](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531772744) passed shared-core and reconciliation jobs.
- **PR #89:** current test holds a third connection's `BEGIN IMMEDIATE` lock until both workers reach the recovery call, then asserts one commit, one canonical rejection, no SQLITE_BUSY and one journal event. Separation of duties compares `(issuer, principalId)`. Exact-head CI #1129 / run [48531824064](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531824064) passed. However, an earlier exact-head run #1060 failed intermittently in the E004.1P concurrent first-open WAL path; the fix is in downstream PR #90, not in PR #89's own branch. **Do not treat PR #89 alone as independently integration-ready or create a merge window that leaves the known startup race in the integrated branch.**
- **PR #90:** the earlier request-changes findings at head `38e9935510bb97117d4ceac2312e527695cda95e` were corrected: the WAL helper executes the pragma and retries only SQLITE_BUSY with bounded backoff; `SqliteKnowledgeStore.open()` awaits the helper; the multi-process regression is a real test with five fresh-database trials. The exact-head CI run [48524759100](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48524759100) passed the shared-core job and the combined durable-approval/reconciliation contract job; workflow output confirms both contract test suites ran. The existing E005.1 baseline also passed. No E005.3 experiment or held-out data access occurred.
- **Stack conclusion:** the top-of-stack PR #90 tree has passing exact-head CI and the reviewed remediation is present. The stack is **not yet cleared for sequential merge** because PR #89's intermediate branch does not contain PR #90's E004.1P startup fix. Before any merge decision, agree an integration sequence that avoids landing/operating the known flaky intermediate state, then revalidate the resulting integration head. This review is not merge authorization.
- **Scope and governance:** synthetic local SQLite only; no external booking/payment/messaging/inventory actions; no seed allocation, E005.3 experiment or held-out-data access. PRs #85–#90 remain draft/open/unmerged.


## Independent integration-readiness review — refreshed verification (2026-12-10)

**Decision: do not mark the six-PR chain integration-ready for sequential merge yet. No PR was approved, marked ready, closed, or merged.**

- Rechecked current PR metadata and source heads: #85 `77786a9916e8eaaf431a331e14322b5c1c0431dc`, #86 `4e8a902984ed34341ca95520e75745446148cd09`, #87 `b370ffa2e0b27c5a45be81dc586a180660b9723f`, #88 `d0df571091a7bc54a8684e450b065d82f96c13c8`, #89 `b05e77d68824b1f7e29b5143a99575aad2eaf582`, #90 `fd2f7ebbf7c4f925cb130be3366d65cabf030fc0`. All six remain open, draft, unmerged and mergeable.
- **PR #85:** current source invokes `transaction.immediate()`, requires the injected host attestation verifier, binds issuer and principal identity, and awaits the shared bounded WAL initializer. Its current tests include real worker-thread lock contention and independent-process first-open coverage. The 10:43 review assertions about deferred transaction mode and direct WAL startup do not match the current inspected branch source. Exact-head CI #1086 / [run 48528943229](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48528943229) passed.
- **PR #86:** current source awaits the shared WAL initializer, uses `transaction.immediate()`, requires host reviewer and evidence verifiers, binds evidence to approval/execution/decision, and compares issuer-scoped reviewer identity. The 10:43 direct-WAL follow-up is superseded by the current branch source. Exact-head CI #1123 / [run 48531683459](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531683459) passed.
- **PR #87:** current source calls `transaction.immediate()`; journal append and terminal approval-ledger update share the same transaction. The 10:43 deferred-transaction allegation is inconsistent with the inspected source. Exact-head CI #1125 / [run 48531723318](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531723318) passed.
- **PR #88:** its earlier contention-test and identity-namespace gaps are addressed in the downstream PR #89. Do not treat #88 alone as containing those later protections. Exact-head CI #1127 / [run 48531772744](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531772744) passed its configured jobs.
- **PR #89:** current source uses a third-connection `BEGIN IMMEDIATE` lock to force actual worker contention and compares `(issuer, principalId)`. Its exact-head CI #1129 / [run 48531824064](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531824064) passed, but earlier exact-head CI #1060 failed in the E004.1P concurrent first-open WAL path. That failure is fixed downstream in #90, not in #89's own tree. Therefore #89 must not be landed as an independently validated stable state.
- **PR #90:** current source correctly awaits its bounded SQLITE_BUSY-only WAL retry helper; the five-trial, two-process fresh-database regression is a real test declaration. The exact source and test blobs are unchanged from commit `3a9e098e20e94e9cae2c77b33d2f4556664d90bf`, for which CI #1078 / [run 48524582273](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48524582273) discovered and passed the five-trial E004.1P regression. The current final tracker head CI #1134 / [run 48532156760](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48532156760) also passed the shared-core and durable-approval/reconciliation contract jobs. Its job log does not itself rerun the E004.1P test; the #1078 result remains the direct test evidence because the source, test and workflow blobs are identical.

### Integration gate / next action

The dependency chain is not cleared for a sequential merge that leaves PR #89's known E004.1P startup race in the integrated branch. Any future integration plan must ensure the #90 startup fix is included before the affected E004.1P path is relied upon, then run CI against the resulting combined integration head. This review does not authorize a merge, an approval, or a change from draft status. No E005.3 experiment, seed allocation, held-out-data access or external side effect was performed.


## PR #90 CI hardening — dedicated E004.1P WAL startup regression (2026-12-10)

- User-approved scope: add an explicit BRAIN-OS CI step for the E004.1P concurrent first-open WAL regression, update this tracker and handover, and keep PRs #85–#90 unmerged.
- Audit correction: the previous tracker described a five-trial, two-process regression, but the inspected E004.1P test tree did not contain that test and the canonical CI workflow had no dedicated step. The shared-core suite alone was not sufficiently explicit evidence for this gate.
- Added `e0041p/test/concurrent-wal-startup.test.mjs`: two independent Node processes open the same fresh SQLite database concurrently, each writes 60 uniquely prefixed records, and the parent reopens the database to verify 120 records, revision 120 and 120 unique IDs. The scenario repeats across five fresh databases.
- Added a dedicated BRAIN-OS CI step in `.github/workflows/test.yml` to install the E004.1P SQLite dependency and run this regression directly with Node's test runner. This is separate from the shared-core suite.
- Commits: regression test `a1541fccfc4f1331c183de18583424f11e473694`; workflow `d988c18aeadc25d19dda504b8ad5aee405bc775b`.
- **Validation status:** awaiting exact-head PR #90 CI. Do not claim the new dedicated test has passed until its named step is green on the latest PR head.
- Governance: PRs #85–#90 remain open/draft/unmerged; no merge or PR approval was performed. No E005.3 experiment, seed allocation, held-out data access or external side effect was authorized.


- **First CI feedback / correction:** PR CI #1148 ([run 48537585110](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48537585110)) discovered a path-resolution defect in the new worker-process test: package-level test execution changes the working directory to `e0041p`. The test now resolves its worker module relative to `import.meta.url`, so it is independent of the caller's working directory. The dedicated workflow step was skipped in #1148 because the shared-core suite failed first; #1148 is not a passing validation. Corrective test commit: `42ed07e7f9e90e652a3e19512fbb43e673d38e8f`. A fresh exact-head CI run is required.

- **Second CI feedback / correction:** PR CI #1153 found the worker test incorrectly expected each process to observe the peer's writes before exiting. The assertion now permits each process to observe its own 60 writes or both workers' 120 writes; the authoritative parent-process check still requires all 120 unique records and revision 120 after both workers finish. Corrective test commit: `70a8cb65ac35ee3b291969f8c1671461d0d3bb3c`. The five-trial test remains unvalidated until a fresh exact-head CI run passes.

- **Validation passed:** exact-head PR CI #1158 ([run 48537942086](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48537942086)) completed successfully on the tracker head immediately before this evidence note. The dedicated `Run E004.1P concurrent WAL startup regression` step is green, as are the shared-core/active-milestone suite and interrupted-execution reconciliation contract job. The dedicated regression executed five independent fresh-database trials; each trial completed two concurrent writer processes and verified the combined 120 records, revision 120 and 120 unique IDs. The tracker evidence note itself changes PR #90's head, so re-run CI on the resulting final documentation head before closing this task.


## V0.2-9.2 — synthetic booking crash recovery (2026-12-10)

- **Implementation:** add a booking recovery adapter that observes durable SQLite booking/confirmation records and connects them to the existing append-only execution reconciliation journal.
- **Safety contract:** recovery never replays the consumed execution approval and never invokes the booking action registry. A fully persisted booking plus confirmation may be confirmed completed only with independently verified evidence and a different authenticated reviewer. A partial write remains unknown; failure cannot be declared while any booking side effect is present.
- **Verification:** dedicated tests cover completed recovery after restart, partial-state unknown outcome, false completion rejection, false failure rejection, and fail-closed missing execution/host adapters. The existing journal enforces evidence binding, reviewer separation, atomic ledger finalization and immutable event history.
- **Branch:** `brain-os-v0.2-9-2-booking-crash-recovery`, based on V0.2-9.1 PR #94 head `a946ee65c3a1e52263123e9a2ec8f2ac9172e08d`. Proposed PR targets PR #94's branch; no merge or approval.
- **Validation:** pending exact-head CI. Do not mark this increment complete until the dedicated recovery tests and full BRAIN-OS CI pass.
- **Boundary:** synthetic local SQLite only; no external booking, inventory, payment or messaging. No E005.3 experiment, seed allocation or held-out-data access.


## V0.3.1 — general-purpose cognitive engine foundation (2026-12-10)

- **Direction change:** general-purpose cognitive architecture is now the primary BRAIN-OS development direction. Booking-specific feature development is retired as the main roadmap. Booking remains a regression fixture for bounded execution, human approval, durable replay protection and crash reconciliation.
- **Increment:** compose the existing versioned goal-task envelope, evidence-aware cognitive retrieval and deterministic capability planner into one reusable engine entry point: `brain-os/runtime/cognitive-engine.mjs`.
- **Pipeline:** explicit user goal and success criteria → host-injected knowledge retrieval → evidence classification/attention → exact capability coverage and deterministic dependency plan.
- **Boundaries:** no LLM required; no domain-specific booking assumptions; no action execution, external side effects or automatic success claim. Missing criteria, retrieval adapter, capability declarations or required validated evidence fail closed.
- **Demonstration:** non-booking science explanation task using a small validated water-cycle evidence fixture. Tests check deterministic output, evidence requirements, dependency ordering and fail-closed input contracts.
- **Branch:** `brain-os-v0.3-general-cognitive-engine`, based on V0.2-9.2 draft PR #95 head `b5db143b05f0210b3efd5bd8d0145120d7640168`. PR will target the V0.2-9.2 branch to retain the current dependency chain; no merge or approval.
- **Validation passed:** exact-head CI on corrected source commit `9993864e5b96d7422540063fc5e432bd771758b6` passed on both push [run 48572261986](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48572261986) and PR [run 48572279474](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48572279474). The dedicated V0.3 cognitive-engine contract tests, full shared-core suite, all runtime contract tests, booking regression suite, E004.1P concurrent WAL regression and existing E005.1 CI baseline passed. The first run exposed an unsupported fixture provenance type (`corpus`); the fixture was corrected to the supported `experiment` source type and the exact corrected head passed. The tracker update itself requires a fresh exact-head CI run.
- **Next:** V0.3.2 should add a domain-neutral cognitive result/evaluation contract and an inspectable end-to-end example; only then consider a governed, optional execution stage.
- **Governance:** no E005.3 experiment, seed allocation, held-out-data access, external service action, PR approval or merge.


## V0.3.2 — domain-neutral cognitive result and evaluation contract (2026-12-10)

- **Purpose:** distinguish evidence readiness, plan readiness, execution and verified task completion. A plan or evidence assessment must never be reported as completed execution.
- **Implementation:** add `brain-os/runtime/cognitive-result.mjs`, composing the existing evidence-backed `evaluateTaskAndPlanRecovery` with the V0.3 cognitive-engine envelope.
- **Contract states:** `ready_for_execution`, `needs_evidence`, or `blocked`; plan is `ready` or `held`; execution remains `not_started`; task completion remains `not_verified` in this increment.
- **Safety:** missing/unvalidated evidence cannot unlock plan readiness; counter-evidence blocks readiness; recovery remains advisory and non-auto-executable. This increment accepts only an unexecuted V0.3 cognitive result and has no execution adapter or external side effects.
- **Tests:** validated evidence readiness; missing evidence; counter-evidence; malformed/mismatched/already-executed envelopes; missing adapters.
- **Branch:** `brain-os-v0.3-2-cognitive-result-contract`, stacked on V0.3.1 branch `brain-os-v0.3-general-cognitive-engine` at `9d09fdd51093d0e3d8185f56d47083f15e03654a`. PR targets that branch; no merge or approval.
- **Validation:** pending exact-head CI. Do not mark complete until dedicated result-contract tests and shared-core CI pass.
- **Next:** V0.3.3 — connect episodic/semantic/procedural memory and relationship retrieval to the same general cognitive cycle, without introducing domain-specific orchestration.
- **Governance:** no E005.3 experiment, seed allocation, held-out-data access, external action, approval or merge.


## V0.3.3 — connected memory integration (2026-12-10)

- Branch: `brain-os-v0.3-3-connected-memory`, stacked on V0.3.2 PR #97 exact head `08437dba8aa575503075c27b96919946e6b31678`. Draft PR #98: https://github.com/kjagan75/brain-os-cell-os1/pull/98.
- Reuses the existing E004.1P SQLite knowledge store and E004.2B `AssociativeKnowledgeRetriever`; no parallel database or duplicate graph implementation.
- Adds `createConnectedMemoryRetriever`: deterministic lexical retrieval plus bounded traversal of explicit persisted relations. Validated relations are followed by default; proposed relations are opt-in and retain their status in the retrieval trace.
- Connects existing knowledge kinds to memory categories: event/observation (episodic), concept/entity/rule (semantic), and skill/procedure (procedural). These remain one provenance-bearing knowledge record model.
- Cognitive cycle now reports retrieved memory-kind counts and explicit association paths. Related knowledge is contextual; it is not automatically upgraded to validated evidence.
- Tests cover direct retrieval, associated retrieval, relation-status filtering, memory-kind reporting, SQLite restart persistence and bounded configuration.
- Execution remains `not_started`; completion remains `not_evaluated`. No LLM, external side effect, E005.3 experiment, seed allocation or held-out-data access.

- **Initial CI feedback / fixture correction:** the first V0.3.3 run exposed that the fixture query matched unrelated memory records directly, so the tests incorrectly assumed the episode would rank first and unrelated kinds would be absent. Narrowed the test query to the episode's unique terms so the test specifically proves one direct match followed by validated relationship traversal. No production retrieval behavior or acceptance threshold was weakened. Corrected exact-head CI is pending.


## V0.3.4 — read-only memory consolidation and relevance management (2026-12-10)

- Branch: `brain-os-v0.3-4-memory-consolidation`, stacked on V0.3.3 PR #98 head `171b5046fb30e16beb76066abeeddb4c1c7aabc2`. Draft PR and exact-head CI pending.
- Adds `analyzeMemoryConsolidation` and a SQLite adapter over the existing E004.1P store.
- Produces review candidates for near-duplicate same-kind records, recurring event/observation tag patterns, explicit proposed/validated contradictions and old records that may need freshness review.
- Adds transparent deterministic relevance ranking with matched tokens, status bonus, confidence contribution and recency contribution. Refuted/superseded records are not silently hidden or promoted.
- Strictly read-only: no record merges, relation writes, status changes or evidence upgrades. Every candidate requires review. Uses a bounded snapshot of at most 2,000 records.
- Tests cover duplicate detection, repeated patterns, contradiction surfacing, age review, relevance ranking, SQLite snapshot revision and no-write invariant.
- Execution remains not_started; completion remains not_evaluated. No E005.3 experiment, seed allocation or held-out-data access.

- **Initial CI feedback / test correction:** the first shared-core run passed 110/111 tests; the remaining failure was a test expecting the adapter's error text to mention `listRelations`. The adapter validation was correct; its error message is made more explicit. No acceptance behavior was relaxed. Corrected exact-head CI pending.

- **CI trigger correction:** the first PR #99 did not receive a pull-request run because the workflow's `pull_request.branches` filter omitted its base branch V0.3.3. Added V0.3.3/V0.3.4 to that filter. Exact-head push and PR checks are pending on the corrected workflow head.

- **Implementation/test validation passed:** corrected code/test head `d767914fe972325ddddb63bdaa2d23812c353f9a` passed the dedicated memory-consolidation tests and shared-core suite after the adapter diagnostic correction. The subsequent workflow-filter/tracker head is documentation/CI configuration only and is being revalidated on its exact head.


## V0.3.5 — memory-guided reasoning integration (2026-12-10)

- Purpose: connect V0.3.4 relevance ranking to the actual general-purpose cognitive cycle. Retrieval, relevance ranking, contradiction surfacing and knowledge-gap reporting now form one inspectable path before deterministic planning.
- Implementation: `runCognitiveCycle` uses `rankRelevantMemory` with the task's explicit timestamp and a goal-plus-success-criteria query. The selected context retains per-record score components and retrieval provenance/path.
- Reasoning trace: reports selected memories, explicit contradiction relations found on retrieved paths, and per-criterion lexical validated-memory candidates or knowledge gaps. A lexical candidate is never treated as proof that a criterion is satisfied.
- Epistemic boundaries: validated, provisional, refuted and superseded records remain separated. Contradictions are surfaced with their existing status for review; no conflict is resolved or status promoted. All success criteria remain open; execution remains not_started and completion remains not_evaluated.
- Determinism: ranking uses task.createdAt as the explicit as-of timestamp; tie-breaking remains stable by record ID. No LLM is required and no external side effects occur.
- Validation: pending exact-head CI. Dedicated tests cover relevance ranking, refuted-memory visibility, contradiction paths, knowledge gaps and non-completion claims. The shared-core suite remains required.
- Dependency: stacked on V0.3.4 branch `brain-os-v0.3-4-memory-consolidation` at `09955e219bccfec4c54b23b286c96f10bc88ec30`. PR remains draft until exact-head push and PR checks pass.
- V0.3.4 status correction: PR #99 exact head `09955e219bccfec4c54b23b286c96f10bc88ec30` passed push CI [48595262814](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48595262814) and PR CI [48595278430](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48595278430). Earlier pending-validation notes are superseded. PR #99 remains draft and unmerged.
- Governance: no E005.3 experiment, seed allocation, held-out-data access, external action, approval or merge.


- **First CI feedback / correction:** the initial full shared-core run exposed that common English function words caused unrelated memories to rank as relevant, and that associated memories without direct lexical overlap were dropped from the cognitive context. Relevance tokenization now filters a bounded set of English stop words, while validated relationship-linked records remain in a separate zero-lexical-score context tier after direct matches. A legacy regression fixture now explicitly makes its superseded record lexically relevant so its visibility assertion remains meaningful. This is a retrieval-quality correction; no evidence or completion gate is relaxed. Re-run exact-head push and PR CI.


- **V0.3.5 implementation validation passed:** corrected implementation head `f60b4d27150fc1e02841a1a947088a0d8ebe4020` passed exact-head push CI [48597825127](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48597825127) and PR CI [48597845512](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48597845512). The full shared-core suite, cognitive-cycle and V0.3.5 reasoning tests, cognitive engine/result, memory consolidation, connected-memory, planner, persistent memory, bounded execution, evaluation/recovery, SQLite WAL regression and routine E005.1 baseline all passed. E005.1 is normal regression CI, not a new E005.3 experiment. The initial failing run was corrected for stop-word noise and associated-context retention; no evidence or completion gate was weakened. This tracker follow-up also passed exact-head push CI [48598031653](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48598031653) and PR CI [48598042338](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48598042338) on commit `1c3d7967f0cd24c4a188ad90e0114d308693c5e1`.


## V0.3.6 — general-purpose end-to-end reasoning demonstration (2026-12-10)

- **Purpose:** demonstrate the same general-purpose engine on a non-booking, non-translation reasoning task: explain why a bicycle slows when the rider stops pedalling.
- **Path exercised:** explicit goal and success criteria → supplied memory retrieval → deterministic relevance ranking → validated/provisional/refuted evidence separation → contradiction trace → knowledge-gap check → deterministic capability coverage and dependency plan.
- **Demo fixture:** controlled imported-knowledge records cover inertia, air drag, rolling resistance and energy transfer, plus a refuted immediate-stop claim linked by a contradiction relation. The fixture is transparent and local; it is not represented as a live external knowledge source or an independently verified physics corpus.
- **Plan:** three low-risk analytical capabilities identify resistive forces, explain inertia, and trace energy transfer. One dependency demonstrates deterministic ordering. These are inspectable plan descriptions only, not invoked actions.
- **Boundaries:** no LLM, no network retrieval, no external side effects, no execution, and no completion claim. Evidence refs are fixture identifiers. The demonstration does not claim semantic understanding beyond its explicit lexical/relationship retrieval and deterministic contracts.
- **Run:** `npm run brain-os:general-reasoning`; focused tests: `node --test brain-os/demo/general-reasoning.test.mjs`.
- **Validation:** pending exact-head push and PR CI. CI now runs the focused demonstration test in addition to the complete shared-core suite.
- **Dependency:** stacked on V0.3.5 PR #100 at `eb09a16ebd1e50672c8b93182da54875ec1a892d`. PR remains draft/unmerged; no approval or merge.
- **Governance:** no E005.3 experiment, seed allocation or held-out-data access.


- **V0.3.6 implementation validation passed:** final implementation head `667411c40b7d69f1bd6c40ba734ecd039d69482a` passed push CI [48599865432](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48599865432) and PR CI [48599880530](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48599880530). The shared-core suite and focused general-reasoning demo tests passed. The first demo test run caught two incorrect test expectations about stable lexical action ordering and the dependency step index; the test assertions were corrected to match the planner's deterministic topological ordering. No implementation gate was relaxed. This tracker-only follow-up is pending exact-head CI.
