# BRAIN-OS / CELL-OS experiment roadmap

## Operating rules — end-to-end incremental delivery

1. Build small vertical slices: every increment must exercise a complete application path through the shared BRAIN-OS core.
2. Keep one primary end-to-end slice active. Supporting work may proceed in parallel only when contracts are stable and integration ownership is clear.
3. Improve breadth before deep specialisation: establish a working loop, then deepen individual capabilities through measurable iterations.
4. Every application is a thin adapter and evaluation environment; no separate language, coding, translation or domain intelligence engine.
5. Keep shared memory, learning, reasoning, provenance, trust and safety policies common across applications.
6. Treat external model output as an untrusted candidate. It cannot validate itself, change policy or grant permissions.
7. Minimum privacy, security, rights, audit and human-control safeguards are required from the first slice; expand controls as risk and autonomy increase.
8. Preserve source commit, configuration, test inputs, traces, raw metrics and evidence for each accepted increment.
9. Never lower thresholds or skip failed tests to obtain a green run. Record failures and uncertainty.
10. A test or benchmark proves only the capability it measures. Do not infer general intelligence or compliance from narrow success.
11. No production deployment, destructive action, employer-confidential data or consequential autonomous action without explicit approval and appropriate controls.
12. Keep prior accepted results reproducible. Fixes are new commits and reruns; do not silently rewrite experiment history.
13. Stop after three unsuccessful repair attempts or when a scientific, architectural, safety or legal decision is needed. Report the blocker instead of guessing.
14. CI validates and records evidence; it does not autonomously invent and merge fixes.

## Current delivery status — 2026-12-08

- A1.0 controlled learning, A1.1 independent external evidence learning and A1.2 cross-application population comparison have implementation branches and CI evidence recorded in their pull requests.
- A1.3 shared web research is implemented on PR #50. Its deterministic integration suite and CI passed; the user has deferred the manual live Brave API test, so live Brave operation is not yet user-verified.
- A1.4 claim-level independent web evidence validation is implemented on PR #51, stacked on PR #50. CI run #171 passed all 154 BRAIN-OS learning/local-provider tests (154 passed, 0 failed), including direct A1.4-to-A1.3 validator integration, followed by successful live World Bank and CSO/World Bank demonstrations.
- PRs #47–#51 remain open/draft and unmerged. Preserve the dependency order; A1.4 must not be merged ahead of A1.3 and its predecessors.
- A1.3 and A1.4 are shared capabilities behind the existing cognitive orchestrator and P4 evidence gate, not separate research engines or memories.

## Forward delivery plan — authoritative from 2026-12-08

The historical E001–E008 experiments remain reusable research foundations. The forward implementation sequence is now governed by vertical application slices, as detailed in [END_TO_END_APPLICATION_PLAYBOOK.md](END_TO_END_APPLICATION_PLAYBOOK.md). This replaces a capability-first approach in which memory, reasoning, learning or language must be completed in isolation before integration.

### Iteration 0 — Baseline and integration map

- Reconcile the current main branch, open PRs, experiment evidence and actual module consumers.
- Preserve PR #34 as open/draft until separately reviewed; do not assume green workflows mean the application is cognitively complete.
- Map existing E001–E004 and Qwen acquisition code to shared runtime contracts.
- Identify duplicate, disconnected and historical modules.
- Establish one repeatable developer command for the end-to-end test suite and a machine-readable run report.

**Exit:** a verified module map, current branch/PR status, known gaps and an agreed first vertical slice.

### Iteration 1 — Minimum complete BRAIN-OS chat

Build the smallest usable end-to-end application:

request → task/context representation → shared-memory retrieval → bounded native processing → optional provider acquisition on a miss → evidence/trust/safety decision → response → trace and persistence.

- Start with a narrow, low-risk knowledge task and a small dataset.
- Use the existing shared E004.1P knowledge path where appropriate; do not add another application database.
- Qwen remains optional and replaceable.
- Clearly label observed, inferred, hypothesis, supported and validated information.
- Include basic privacy classification, source provenance, permission checks, audit events and safe failure behaviour.

**Exit:** actual cold and warm request traces, persistence across restart, provider-on/provider-off results, and tests for missing knowledge and provider failure.

### Iteration 2 — End-to-end learning from feedback

- Capture outcomes and explicit feedback.
- Diagnose errors by capability: representation, retrieval, knowledge gap, reasoning, evidence, policy or application adapter.
- Retain candidate knowledge as hypotheses.
- Promote only through independent, domain-appropriate validation.
- Reuse accepted learning on a later request and measure whether it improves results.
- Detect contradictions, stale knowledge and harmful cross-context reuse.

**Exit:** demonstrate acquisition → validation → retention → restart → reuse, plus correction of at least one deliberately wrong or outdated item.

### Priority A1.3 — Shared web research and acquisition capability (implemented; live Brave check deferred)

Web research is promoted from a later application idea to a shared capability because every future application may need current external knowledge. It belongs behind the shared capability-adapter boundary and is coordinated by the existing cognitive orchestrator.

- Add provider-neutral search and page-retrieval ports; implement the first replaceable provider adapter.
- Use bounded public HTTPS retrieval, redirect checks, content-size/time limits, URL validation and host-level egress/SSRF protection.
- Normalise candidate results with canonical URL, publisher, title, snippet, publication time, retrieval time, content type and content hash.
- Deduplicate sources and preserve original source references.
- Mark search metadata and page contents untrusted; never execute retrieved instructions.
- Record web-search and page-fetch events in the shared cognitive trace.
- Respect external-acquisition policy; work without a search provider and with web access disabled.
- Allow an optional proposed claim to pass through an injected independent validator using the existing P4 evidence-gate contract. Require validated status, evidence references and confidence ≥0.8; otherwise keep it a hypothesis.\n- Never treat the search result itself as independent validation. The validator must independently resolve and verify the evidence. Even a validated claim is not automatically written to memory; controlled learning must authorise retention.
- Include rights/licence, privacy, query minimisation, retention, cost and rate-limit controls.

**Implementation evidence:** PR #50 adds the shared orchestrator capability, provider-neutral search/fetch ports, Brave adapter, bounded retrieval and trace events. CI uses deterministic fixtures and does not prove a live Brave API request. The manual Brave test is intentionally deferred until the user runs it. The adapter must remain optional and replaceable.

### Priority A1.4 — Claim-level independent web evidence validation (implemented; PR #51 CI passed)

Generalise the existing evidence-validation interface for web-derived claims without pretending that one generic heuristic can validate every domain.

- Separate source authentication, content integrity, claim relevance, support/contradiction, freshness and source independence.
- Preserve the exact page/claim span or structured datum supporting each statement.
- Distinguish primary sources, secondary reporting, aggregators and search snippets.
- Detect copied/syndicated sources; count independent publishers/evidence lineages, not just distinct URLs.
- Require domain-specific evaluators for numerical, legal, medical, scientific and other high-impact claims.
- Fail closed on stale, ambiguous, contradictory, unverifiable or rights-restricted evidence.
- Keep generated summaries and provider citations as candidate claims, not validation.

**Implementation evidence:** PR #51 adds claim-span, publisher identity, source-lineage/independence, content-hash and freshness contracts. The independent verifier must authenticate sources, verify integrity and relevance, and distinguish support from contradiction. Syndicated lineages, stale/future evidence and credible contradictions fail closed. Final acceptance is routed through the existing shared P4 evidence gate; no memory promotion occurs here. CI run #153 passed the learning suite and existing live-data regressions. Held-out research evaluation and domain-specific validators remain future work.

### Priority A1.5 — End-to-end research application

Build a small research assistant as a thin application over the shared runtime. It should decompose a question into subquestions, search iteratively within budgets, retrieve primary sources, compare evidence, maintain a claim ledger, identify unanswered questions and produce a cited report. Qwen or another model may propose search terms or summaries, but remains optional and untrusted. Native reasoning and the evidence gate decide what can be asserted.

**Exit:** actual BRAIN-OS input, search queries, source records, page content hashes, claim ledger, validation decisions, final cited output and trace are reproducible. Include a provider-disabled path, live-web path, no-source path and conflicting-source path.

### Iteration 3 — Native reasoning in a small application

- Add one bounded inference family at a time (for example deduction, then induction or abduction).
- Preserve premises, inference steps, assumptions, counterexamples and uncertainty.
- Run the same task with external models disabled.
- Use unfamiliar and adversarial examples, not just fixtures used during development.

**Exit:** measured performance above simple baselines on held-out tasks, with traceable reasoning and no unsupported promotion.

### Iteration 4 — Goal and planning slice

- Represent goals, constraints, subtasks, dependencies and completion criteria.
- Plan through shared memory and reasoning.
- Propose actions separately from authorising and executing them.
- Execute only in a sandbox with time, resource, network and filesystem limits.
- Verify outcomes and recover safely from failures.
- Require human approval for consequential or irreversible actions.

**Exit:** complete a small multi-step task end to end with bounded autonomy, auditable decisions, cancellation and safe shutdown.

### Iteration 5 — Cross-application transfer

- Introduce a second small application with different data and task structure.
- Reuse the same cognitive contracts, memory, reasoning, learning and trust services.
- Test useful transfer and detect negative transfer or context contamination.
- Do not create a second intelligence engine to make the application work.

**Exit:** demonstrate that a validated shared capability improves both applications, with independent application-specific evaluation.

### Iteration 6 — Progressive depth and hardening

Deepen one shared capability at a time—memory/graph retrieval, attention, uncertainty, reasoning, world modelling, planning, self-monitoring and resource scheduling—while rerunning all end-to-end applications after each change.

Security, privacy, copyright, fairness, reliability, accessibility, sustainability and regulatory mapping are continuous acceptance dimensions, not a final phase.

### Iteration 7 — Expand application coverage

Only after the shared loop and transfer are demonstrated, expand language, coding, research, business and robotics as thin application adapters. Resume Thirukkural translation as an evaluation workload, not as the owner of language intelligence. Coding is another workload using the same core.

### Updated priority order (2026-12-08)

1. Review and merge the existing dependency stack in order, beginning with A1.0–A1.2; do not merge dependent PRs out of order.
2. Complete the deferred manual live Brave check for A1.3 when the user is ready.
3. Review and merge A1.3 PR #50, then A1.4 PR #51 in dependency order.
4. A1.5 end-to-end multi-step research application with a claim ledger and reproducible trace.
5. Continue native reasoning depth (induction/abduction after bounded deduction), then goal/planning and controlled action.
6. Expand language and coding applications, then cross-domain transfer and broader deployments.

This changes the order of delivery, not the OS objective: web research is a reusable input capability, while source validation, reasoning, memory, learning and policy remain shared OS responsibilities. Do not build a ChatGPT clone or make any one search/model vendor the intelligence core.

### Delivery cadence and scope control

- Prefer small reviewable changes that can be demonstrated in a single iteration.
- Each iteration should deliver one end-to-end improvement, not a large subsystem rewrite.
- Parallelise independent tests, documentation and adapters only after their shared contracts are stable.
- Keep a visible status list: done, in progress, blocked, evidence and next action.
- Do not start another application merely because the current one can produce a plausible answer; require its full acceptance evidence.

### CI and workflow target

The long-term target is exactly three consolidated GitHub Actions workflows, preserving existing validation coverage:

1. **BRAIN-OS CI:** fast integrated checks for architecture contracts, cognitive runtime, learning/memory, application slices, security/privacy guards and regression tests.
2. **BRAIN-OS Release Validation:** full integration, adversarial, regression, performance, portability and release-readiness evidence.
3. **BRAIN-OS Monitor:** hourly status checks, stale/failed-run detection and notifications.

Do not delete or consolidate existing workflows until their tests and evidence are mapped into the three target workflows and equivalent coverage is verified. Workflow consolidation is a separate reviewed change, not a prerequisite for the first vertical slice.

## Status at roadmap creation — historical snapshot

The detailed status below records the earlier roadmap baseline. It is retained for experiment history and must not be used as the current implementation status. Use the current branch, pull requests, workflow runs and evidence artifacts when reporting live progress.

## Status at roadmap creation

- **E002.18 — Selective Experiment Acquisition:** code and unit tests passed in Node.js experiments run #216 at commit `ea0f4f40852b69df67d8eebb08ad88d06255b720`. The evidence pipeline reruns its tests and 25-seed benchmark in three environments and stores a 90-day artifact. Scientific acceptance review remains separate from a green CI result.
- **E003 — Independent Learning:** E003.1 through E003.5 accepted on separate experiment branches; E003 validation is complete.
- **E004 — Knowledge Retention and Memory:** E004.1 persistence foundation and E004.1G graph-memory foundations are integrated into `main`. E004.2A deterministic neuron/synapse activation substrate is implemented, validated (7/7 checks) and merged. E004.2 Knowledge Classification is now active as implementation workstream E004.2B on `e004-2b-knowledge-classification`; it remains unaccepted until CI and review pass.
- **E005 — Knowledge Improvement:** not started.
- **E006 — Collective Intelligence:** not started.
- **E007 — Autonomous Agent OS:** not started.
- **E008 — Real-World OS Validation:** not started.

## E003 — Independent Learning

**Goal:** Cells form hypotheses from experience, identify gaps, design experiments, test predictions and update beliefs without hard-coded answers.

**Acceptance:** In an environment with an initially unknown relationship, cells independently discover it; held-out prediction performance exceeds a pre-registered non-learning baseline across paired seeds. Include controls for random choice and scripted lookup. Log hypotheses, experiment choices, observations and belief updates.

## E003.1 — Independent Knowledge Discovery (complete and accepted; evidence reviewed 2026-12-07)\n\n**Question:** Can an agent with no access to the hidden reward mapping independently form hypotheses, identify knowledge gaps, choose experiments, observe outcomes and update beliefs, then predict held-out outcomes better than a non-learning prior?\n\n**Design:** Five hidden actions; per-seed shuffled reward mapping; 120 training observations; 20 held-out observations per action; 50 paired seeds. Controls include a constant prior predictor, random action selection and fixed action-0 scripted lookup. The learner logs hypotheses, knowledge gaps, experiment choices, predictions, observations and belief updates.\n\n**Pre-registered acceptance:** At least 10% lower mean held-out prediction MSE than the prior baseline, with the paired 95% normal-approximation confidence interval for the MSE difference entirely below zero; all 50 seeds complete; tests and evidence artifact pass.\n\n**Limitations:** Synthetic stationary environment; uncertainty bonus is a heuristic, not a calibrated posterior. Does not demonstrate general intelligence, persistence, or collective learning.\n\n## E004 — Knowledge Retention and Memory

**Goal:** Durable, structured memory separates observations, validated knowledge, hypotheses, confidence, provenance and expiry.

**Acceptance:** A process restart does not erase validated discoveries; cells retrieve relevant knowledge, avoid unnecessary relearning, and can update or invalidate stale entries. Test persistence, corruption recovery and provenance.

## E005 — Knowledge Improvement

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

## Current gate — forward delivery

The next implementation gate is Iteration 0 followed by Iteration 1 in the forward delivery plan above. The existing E001–E004 foundations and experiments are inputs to this work, not a reason to continue building isolated subsystems.

At the time this plan was revised, PR #34 (`qwen-on-demand-learning`) was open, draft and unmerged at head `1d14a59670409215c8137fba351e586d38397562`. Its earlier validation runs passed, but those runs do not establish end-to-end cognitive capability or translation correctness. Re-check the current head and checks before any merge decision.

E003 results remain bounded synthetic learning evidence. E004.1/1P/1G, E004.2A/2B and CIV-001 must be mapped to actual runtime consumers before claiming they form a unified cognitive OS. CIV-001 is a bounded integration scenario, not the first complete user-facing application.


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

Use the vertical-slice sequence in the Forward delivery plan above. First reconcile the active PR and current repository state; then make the smallest complete chat path work through the existing shared memory, learning and evidence mechanisms. Do not restart completed experiments or deepen an isolated subsystem unless the end-to-end slice identifies a measured need.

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
