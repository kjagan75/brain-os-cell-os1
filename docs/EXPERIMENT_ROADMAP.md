# BRAIN-OS / CELL-OS experiment roadmap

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

- **Active work:** E005.3.12 scenario/acceptance-gate redesign is documented as a proposal on branch `e005-3.12-scenario-gate-redesign`. It is not frozen or execution-authorized. The BRAIN-OS v0.1 strategy is recorded on draft PR [#71](https://github.com/kjagan75/brain-os-cell-os1/pull/71), stacked on E005.3.11 draft PR [#70](https://github.com/kjagan75/brain-os-cell-os1/pull/70) and E005.3.10 draft PR [#69](https://github.com/kjagan75/brain-os-cell-os1/pull/69). None of these PRs is merged.
- **E005.3.10 one-shot development evaluation:** GitHub Actions run [#48407400203](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48407400203) completed successfully on 2026-12-09. It executed 140 paired episodes / 420 detector-arm runs using development seeds 59000–59019. All eight frozen gate values passed. Artifact: `e005.3.10-development-59000-59019` (artifact ID 16336243801). The range is consumed and permanently closed; no reruns, retries or seed replacement.
- **E005.3.11 evidence audit:** the preserved report's eight gate counts and paired delay statistics were independently recomputed from episode-level signals. A tamper test confirmed that an inconsistent summary is rejected. No detector execution, new seed consumption or held-out access occurred.
- **Blocking scientific/design finding:** the scenario labelled near-boundary sustained shift generates high residuals only at indices 16–19 and 24–27, then returns to low residuals through index 59. It is not a sustained shift. The candidate emits an increase then a decrease signal in all 20 episodes; the decrease may be valid recovery detection under the actual stream, but the frozen gate does not score that phase.
- **Performance finding:** on moderate sustained shifts, the candidate mean detection delay is 9 observations versus 5 for the prior confirmed detector (candidate is 4 observations slower). On both return-to-baseline directions, the candidate is 4 observations faster (7 versus 11). The paired intervals are zero-width because the paired differences are identical across the 20 generated seeds; these are descriptive fixture results, not population-level uncertainty.
- **Validator finding:** the original E005.3.10 validator cross-checks summary fields but does not independently derive gate counts from episode-level evidence. The new E005.3.11 auditor performs that recomputation.
- **Decision:** E005.3.10's configured gates pass, but **the candidate is not ready for integration**. No merge is authorized. No new efficacy benchmark or fresh seed range is authorized yet.
- **E005.3.12 proposal:** correct the near-boundary scenario into separate sustained, recovery and intermittent contracts; score premature reversals and expected recovery; propose a +1-observation moderate-shift latency non-inferiority margin; retain raw observations and independently recompute gates. These are proposals pending user design review. No fresh seed range is selected or reserved.
- **E005.4 held-out acceptance:** remains separate and blocked. Development results cannot authorize held-out access or substitute for held-out acceptance.
- **Seed policy:** 59000–59019 is consumed and closed. Previously consumed development and held-out ranges remain closed; no new range is reserved.
- **Deferred:** Thirukkural/language work, coding applications, A1.3/A1.4/A1.5 and unrelated historical reruns remain deferred and are not E005 gates.
- **Workflow policy:** exactly three automated workflows — BRAIN-OS CI, BRAIN-OS Release Validation and BRAIN-OS Monitor. CI success is not scientific acceptance. Explicit user approval is required before merging implementation PRs or authorising another efficacy run.

## Current execution priority update (2026-12-09 — supersedes older priority statements)

- **Strategic priority:** deliver **BRAIN-OS v0.1**, a lightweight, CPU-first end-to-end vertical slice, before deepening every individual capability. The repository's canonical master plan now records the approved strategy.
- **E005.3.11:** independent evidence audit completed on draft PR [#70](https://github.com/kjagan75/brain-os-cell-os1/pull/70), stacked on draft PR [#69](https://github.com/kjagan75/brain-os-cell-os1/pull/69). Both remain open and unmerged.
- **E005 detector status:** configured E005.3.10 gates passed, but the E005.3.11 audit found the near-boundary scenario was not sustained, recovery was unscored, candidate moderate-shift detection was slower than the prior confirmed detector, and the original validator was not fully independent. Candidate is not approved for integration.
- **Minimum E005 closure:** E005.3.12 design correction; E005.3.13 fresh development-only evaluation proposal/execution only after explicit user approval; E005.3.14 independent evidence review and integration decision. Do not access held-out data. Seeds 59000–59019 remain closed.
- **Safe prototype path:** retain the previously confirmed detector behind an interface if needed; isolate the unaccepted candidate. This is not an E005 acceptance or merge decision.
- **BRAIN-OS v0.1 increments:** V0.1-1 goal/task contract; V0.1-2 cognitive cycle; V0.1-3 learning and memory; V0.1-4 bounded execution; V0.1-5 evaluation and recovery; V0.1-6 integrated demonstration.
- **First demonstration:** a purpose-built Node.js booking-workflow sample, with a complete goal-to-result cycle, inspectable trace, evidence-backed retrieval, restart-persistent knowledge, sandboxed action and honest uncertainty/resource reporting. No employer-confidential code.
- **Architecture guardrails:** preserve the shared, model-independent cognitive core; reuse accepted E003/E004 components; external LLMs remain optional; CPU-first; no separate application-specific authoritative memory or reasoning engines.
- **After v0.1:** deepen E005, then E006 collective intelligence, E007 autonomy and E008 real-world transfer based on measured bottlenecks. This workstream does not renumber or bypass canonical milestones.
- **Governance:** three workflows only (BRAIN-OS CI, BRAIN-OS Release Validation, BRAIN-OS Monitor); CI success is not scientific acceptance; explicit approval remains required for merges and efficacy benchmark execution.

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

**Current status (2026-12-09):** E005.1 benchmark foundation merged in PR #53; E005.2 append-only revision persistence merged in PR #54. E005.3 shared cognitive learning cycle is in draft PR #55. BRAIN-OS CI #532 passed with 20 E005 tests and retained the training/validation development report. The candidate improves on no-update and naive overwrite in combined contradiction/shift validation but does not beat majority/recency on Brier score. Deterministic information-gain verification selection is implemented; executable verification and durable prediction journaling remain outstanding. Held-out candidate evaluation remains deferred to E005.4. A1.3/A1.4/A1.5, Thirukkural/coding applications, and standalone historical experiment reruns remain deferred and are not E005 gates.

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


## E005.3.7 independent detector review (2026-12-09)

- Review record: `e005/reviews/E005.3.7-independent-detector-review.md`.
- Decision: **not ready for integration**. This is a review-only milestone; no detector code was changed and no benchmark was run.
- Exit criteria: fix the public configuration contract or remove misleading options; add boundary-shift and missed-transition state tests; retain challenge-only/evidence-gated revision behaviour; pass shared-core CI. Any further efficacy evaluation requires a fresh development-only range and explicit user approval. E005.4 held-out acceptance remains blocked.


## E005.3.8 — detector configuration and robustness correction (2026-12-09)

- **Status:** implementation and deterministic regression tests added; canonical BRAIN-OS CI passed.
- `comparisonWindowSize` now controls the comparison horizon: it must be even and >=4, and the detector derives the non-overlapping micro-window size as half that value. The active value 8 therefore means two four-observation evidence units.
- `confirmationsRequired` now directly configures the latest-three sequential evidence accumulator; accepted values are 2 or 3. The invalid/misleading value 1 is rejected. The active development candidate configuration is aligned to 2; historical consumed manifests and reports remain unchanged.
- Added deterministic tests for below-floor sustained shifts, two qualifying windows separated by a quiet window, the linked seed-58018 missed-upshift/return path, effective configuration, and snapshot/reset state.
- Challenge-only and evidence/provenance-gated knowledge revision semantics are unchanged. No benchmark was run, no seeds were allocated or consumed, and no held-out data was accessed.
- **CI evidence:** [BRAIN-OS CI #48384435714](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48383867957) passed: active shared-core regression, detector unit tests, benchmark protocol syntax/preflight and smoke fixture. Efficacy benchmark steps were skipped. Legacy journal compatibility is retained: new configurations reject confirmation value 1, while replay maps historical value 1 metadata to the old effective two-of-three rule. A dedicated replay regression passed.
- **Next gate:** independent review of the corrected implementation, then propose a fresh development-only efficacy protocol. Integration remains blocked pending that review and any separately approved development efficacy evaluation.


## E005.3.9 — independent implementation review (2026-12-09)

- Review record: `e005/reviews/E005.3.9-independent-implementation-review.md`.
- Decision: implementation review passes for a separately approved fresh development-only efficacy evaluation. This does not authorise integration, merge or held-out acceptance.
- The E005.3.8 configuration fixes, deterministic boundary/state tests, legacy journal replay compatibility and challenge-only revision boundary passed static review. Canonical BRAIN-OS CI #48384435714 passed shared-core and detector validation; efficacy benchmark jobs were skipped.
- Clarification before integration: the three-of-three confirmation policy still re-baselines from the latest two same-direction supporting micro-windows. Document and regression-test this deliberate distinction between confirmation count and baseline sample count.
- Next: prepare a frozen development-only paired efficacy protocol, verify a genuinely unused range against manifests and CI history, then obtain explicit user approval before any execution. Seed range 58000–58019 remains permanently closed. Held-out acceptance remains blocked.


## E005.3.10 — development protocol and freshness audit (2026-12-09)

- Review record: `e005/reviews/E005.3.10-development-protocol-review.md`; protocol proposal: `e005/bench/e005.3.10-development-protocol-proposal.json`.
- Clarified post-confirmation baseline policy: exactly the latest two same-direction qualifying micro-windows are used after either two-of-three or three-of-three confirmation. Snapshot exposes the fixed count and a new three-of-three regression asserts the exact sample selection.
- Proposed development range 59000–59019: no prior use found in the audited E005 manifests/triggers, branch names, commit/issue searches or GitHub Actions history. The range is not reserved pending explicit approval.
- Proposed paired protocol: seven scenarios, 20 seeds, 140 paired episodes, three arms / 420 detector runs; retains six prior gates and adds near-boundary detection and intermittent-boundary false-challenge gates.
- No benchmark or seed allocation occurred and held-out data remained untouched. The dedicated one-shot runner/validator must be implemented and pinned before any execution.
- Separate E005.4 full-cycle held-out run #48312495492 on 40000–40099 failed distribution-shift safety (three post-shift reversions); the range is permanently closed.
- Next: obtain explicit user approval of the proposed range and protocol before preparing the one-shot execution trigger or running a benchmark.


E005.3.10 CI #48389191470 passed: detector unit tests 21/21, shared learning tests 70/70, E005.3.5 protocol tests 4/4, and non-consuming preflights/smoke validation passed. Efficacy execution was skipped and no proposed seeds were consumed.
