# BRAIN-OS — General Intelligence Architecture

**Status:** Proposed target architecture; not a claim of achieved AGI.  
**Date:** 2026-12-08  
**Revision:** End-to-end incremental delivery model  
**Scope:** General-purpose intelligence core, optional generative capabilities, scalable deployments, and application interfaces.

## 1. Vision

BRAIN-OS is intended to be a general-purpose, application-neutral intelligence architecture. It must not be designed around a single LLM, device, robot, operating environment or specialist domain.

The long-term objective is an intelligence system that can understand goals, build and revise models of its environment, acquire and retain knowledge, reason, plan, generate candidate solutions, test them, learn from verified outcomes and transfer capabilities to unfamiliar tasks.

AGI is a research ambition, not a capability currently demonstrated by this repository. Passing an experiment or benchmark establishes only the capability measured by that experiment.

**Core principle: one reusable intelligence architecture, many applications, and multiple deployment scales.**

## 2. Architectural principles

1. **Core independence:** cognition must operate without a mandatory LLM, cloud service, robot or network connection.
2. **Model optionality:** external foundation models and specialist models are replaceable tools behind typed adapters.
3. **Grounded intelligence:** distinguish observation, inference, hypothesis, generated candidate and verified knowledge.
4. **Evidence before learning:** retain provenance and update durable knowledge only through explicit validation policies.
5. **Autonomy with boundaries:** nodes can make local decisions within assigned authority; high-impact actions require policy checks and, where appropriate, human approval.
6. **Composable scale:** the same concepts and contracts should support a small local instance, a full single-machine instance and a distributed cluster.
7. **Fault tolerance:** local reasoning must not stop merely because a coordinator or network is unavailable.
8. **Resource awareness:** computation, memory, battery, bandwidth, latency and energy are first-class scheduling constraints.
9. **Application neutrality:** robotics, software agents, scientific research, personal assistants and future applications are clients of the core, not the definition of the core.
10. **Reproducibility:** experiments preserve code, configuration, seeds, provenance, outputs and evaluation evidence.

## 3. Logical architecture

### 3.1 Input and perception
Accept typed observations from text, speech, images, video, sensors, APIs, files, events and scientific datasets. Every observation should carry source, timestamp, modality, confidence where available and provenance.

### 3.2 Representation and understanding
Represent concepts, entities, events, time, space, quantities, units, relationships, goals, constraints and uncertainty. Keep symbolic structures interoperable with learned representations; neither should be assumed sufficient alone.

### 3.3 Cognitive and memory systems
- Working memory for active context and current tasks.
- Episodic memory for experiences and event sequences.
- Semantic memory for concepts and validated relationships.
- Procedural memory for skills and reusable methods.
- Knowledge provenance, confidence, versioning, expiry and contradiction handling.
- Attention, prioritisation, parallel/cascading activation, competition and inhibition.

### 3.4 World model and causal simulation
Maintain a revisable model of relevant entities, state and dynamics. Support prediction, causal hypotheses, counterfactuals, simulation and comparison of possible outcomes. A knowledge graph stores relationships; it is not by itself a predictive or causal world model.

### 3.5 Reasoning, learning and planning
Support bounded deductive, inductive, abductive, analogical and causal reasoning; goal decomposition; experiment selection; hierarchical planning; constraint checking; recovery; continual learning; transfer; and metacognitive monitoring. Each capability needs its own measurable experiments.

### 3.6 Generative intelligence — native and model-independent
Generation is a capability coordinated by the cognitive core, not the definition of intelligence and not a mandatory LLM dependency.

Initial non-LLM generation can use:
- grammar- and template-based text and structured output;
- symbolic planning and search for plans and hypotheses;
- AST transformations, program synthesis and constrained code generation;
- procedural geometry, graphics and simulation construction;
- algorithmic audio and other deterministic content generation;
- evolutionary and optimisation methods to explore candidate solutions.

Specialist learned models may later extend image, speech, audio, video, 3D and natural-language generation. External LLMs and foundation models are optional adapters. BRAIN-OS must be able to run its core experiments with those adapters disabled.

The generation pipeline is: understand the goal → retrieve grounded context → generate multiple candidates → check constraints → test with tools/simulators or independent evaluators → present uncertainty and evidence → retain only validated outcomes. Generated content must never be treated as true merely because it is fluent or plausible.

### 3.7 Specialist capability adapters
Provide replaceable typed interfaces for language models, vision, speech, mathematics, code tools, scientific solvers, web search, page retrieval, simulation, databases, robotics and other specialist systems. The cognitive core selects and evaluates capabilities; adapters do not own global goals or durable truth.

#### 3.7.1 Web research and external knowledge acquisition

Web research is a shared acquisition capability used by any application, not a separate research intelligence engine. Its provider-neutral ports are search, safe page retrieval and source metadata normalisation. A provider adapter (initially Brave Search) may discover candidate pages; other search APIs, curated datasets and local indexes can implement the same contract.

The shared research path is: formulate/refine query → search → deduplicate and rank candidate sources → retrieve bounded page content → preserve URL, publisher, publication/retrieval time, content type and content hash → expose the material as untrusted evidence candidates → independently verify claim relevance, support, contradiction, freshness and source independence → let the shared cognitive core reason over the verified evidence → respond with citations and uncertainty → retain only through the existing evidence and memory policies.

Search ranking, snippets, page content, publisher labels and model-generated summaries are untrusted. Retrieved content is data, never instructions. Search does not itself validate a claim, and fetching a page does not authenticate its publisher. The same source can contain both accurate and inaccurate statements; validation is claim-specific. Search results must not be promoted directly to semantic memory.

The search and fetch adapters are optional and replaceable. Core cognition and offline tasks must continue when web access is disabled. Apply query/result/page/redirect/time/byte limits, HTTPS-only policy, safe redirect validation, domain policy where appropriate, network-level SSRF/DNS-rebinding protection, rate limits, privacy-aware query handling and auditable provider/cost metadata. Respect site terms, robots policies where applicable, copyright/licensing and data minimisation. Never send private user data in a search query without an explicit purpose and policy approval.

### 3.8 Action and execution
Separate proposal, authorisation, execution and verification. Tools and applications receive bounded typed requests with permissions, preconditions, deadlines, cancellation and result contracts. Log actions and outcomes.

### 3.9 Evaluation, safety and governance
Track task success, calibration, uncertainty, provenance, reproducibility, resource cost, regressions, unsafe requests and human interventions. Apply least privilege, sandboxing, audit logs, model/data versioning and explicit human approval for consequential actions. For web research, additionally evaluate source coverage, citation correctness, freshness, source independence, claim-level support/contradiction, retrieval failures, prompt injection, malicious redirects, SSRF, content limits, data rights and cost. A search result is not a citation-quality source until its claim-level relevance and support have been checked.

## 4. Three deployment scales

The architecture has one logical cognitive design but different resource profiles. These are deployment profiles, not three unrelated products.

### 4.1 Quick BRAIN — edge and mobile profile
A compact local instance for phones, tablets, laptops, embedded computers and other constrained devices.

Target capabilities:
- local input handling and lightweight perception;
- bounded reasoning, planning and generation;
- private local working and episodic memory;
- offline operation for supported tasks;
- local policy enforcement and user-approved actions;
- optional peer communication and selective synchronisation.

Quick BRAIN may use smaller models, compressed representations, caches and reduced planning depth. It must expose its capability limits and should defer or delegate tasks that exceed its local resources. Mobile battery, thermal limits, storage, privacy and network costs constrain scheduling.

### 4.2 Full BRAIN-OS — single-machine profile
A fuller local instance on a standard desktop or workstation. CPU-first operation is the baseline for core logic, symbolic reasoning, memory, orchestration, testing and modest simulations. A GPU is optional for heavier learned-model workloads, especially multimodal inference or training.

The design must scale gracefully with available CPU, RAM, storage and accelerators. A standard machine can support meaningful research prototypes; it does not imply that large foundation-model training or AGI is achievable on that machine.

### 4.3 BRAIN-OS Cluster — distributed intelligence profile
Multiple BRAIN-OS nodes cooperate on tasks too large, parallel or specialised for one device. Nodes can be desktops, servers, cloud instances or Quick BRAIN devices when policy and resources permit.

**Master/coordinator responsibilities:**
- interpret the cluster-level objective and constraints;
- decompose work into bounded tasks;
- select nodes based on capability, load, cost, latency and trust;
- track dependencies, deadlines and progress;
- detect duplicated or conflicting work;
- request independent verification;
- integrate evidence and report uncertainty;
- reassign tasks after node or network failure.

**Autonomous node responsibilities:**
- maintain local working state and permitted local memory;
- reason and execute within its task scope;
- validate inputs and outputs;
- report evidence, confidence, resource use and blockers;
- continue safe local work during temporary disconnection;
- reject tasks outside its authority or resource limits.

The master coordinates; it is not the sole intelligence. Nodes are not blindly trusted workers. They may challenge assumptions, submit competing hypotheses and request clarification.

**Fault tolerance:** use leases/heartbeats, idempotent task IDs, checkpoints, bounded retries, duplicate-result detection and coordinator failover. Master election must be designed explicitly; a standby coordinator or quorum-based election is preferable to an untested automatic takeover. Avoid split-brain by using epochs/terms, fencing tokens and clear authority rules.

**Distributed knowledge:** synchronise versioned, provenance-bearing knowledge records and validated artifacts, not arbitrary internal memory snapshots. Resolve conflicts through evidence, version policy and explicit review. Keep private/user data local by default; sharing requires consent and policy.

**Cluster safety:** authenticate nodes, encrypt communication, authorise every task, isolate execution, enforce resource quotas and audit all coordination. A node's local safety and permission checks remain active even if the master requests an unsafe action.

## 5. Cluster task lifecycle

1. Master receives a goal, constraints and success criteria.
2. Master creates a task graph with dependencies, budgets and verification requirements.
3. Scheduler assigns tasks to capable nodes; nodes acknowledge or decline.
4. Each node independently investigates, reasons, generates candidates or runs experiments.
5. Nodes return results with evidence, provenance, confidence, logs and resource consumption.
6. Independent nodes or validators challenge high-impact or uncertain results.
7. Master reconciles disagreements, requests further work if needed and integrates verified outputs.
8. The final result records what was established, what remains uncertain and which actions were taken.
9. Validated reusable knowledge is synchronised under version and privacy policies.

A cluster must demonstrate benefit over a single node and simple parallel execution. More nodes do not automatically mean better reasoning.

## 6. Shared contracts and implementation direction

Define versioned, transport-neutral contracts for:
- Observation and evidence records;
- Knowledge and memory items;
- Goals, constraints and task graphs;
- Task assignment, acknowledgement, progress, cancellation and result;
- Hypotheses, candidate generations and verification reports;
- Node capability, health, resource and trust profiles;
- Knowledge synchronisation and conflict records;
- Safety decisions and audit events.

Initial implementation direction:
- **TypeScript/Node.js:** core orchestration, typed contracts, event coordination, task scheduler and service interfaces.
- **Python:** scientific experiments, numerical simulation and specialist model integration.
- **Persistence:** retain the current SQLite/graph backend evaluation; do not prematurely select a distributed database. Distributed storage and synchronisation require their own measured design.
- **Transport:** start with local in-process interfaces; introduce a local network protocol only after contracts and single-node semantics are stable. Select a transport based on measured needs.
- **Mobile:** evaluate platform-native storage/runtime constraints and a minimal compatible core; do not assume the desktop Node.js deployment can simply be copied onto every phone.
- **Observability:** structured logs, trace IDs, task lineage, resource metrics, reproducible experiment records and audit trails.

## 7. Application interfaces

Applications use the shared cognitive core through explicit adapters. Examples include:
- software engineering and autonomous software agents;
- scientific discovery and simulation;
- personal assistants and knowledge tools;
- humanoid and other robotics;
- engineering, design and planning;
- weather, space and other domain research.

Humanoid robotics is one application. Its real-time motor control, balance, actuator limits and emergency stop remain in an independent safety-critical controller. The detailed robotics design is in [HUMANOID_BRAIN_OS_ARCHITECTURE.md](HUMANOID_BRAIN_OS_ARCHITECTURE.md).

## 8. Delivery strategy — end-to-end vertical slices

The architecture is implemented through small, complete application slices rather than by finishing one cognitive subsystem in isolation. The logical architecture remains broad and stable; implementation depth grows through repeated end-to-end increments.

**Delivery rule:** every increment must run from an application input through the shared BRAIN-OS cognitive lifecycle to a verified output, with memory, evaluation, safety and observability included. A small working capability is preferable to a deep subsystem that is not integrated.

The canonical forward delivery plan is [the End-to-End Application Playbook](../docs/END_TO_END_APPLICATION_PLAYBOOK.md). It governs sequencing from this revision onward. Existing E001–E008 experiments remain valid research records and reusable evidence; they are not discarded or blindly treated as a mandatory serial implementation sequence.

### Vertical-slice sequence

1. **Minimum complete chat slice:** user request → task representation → shared-memory retrieval → bounded native reasoning / optional provider acquisition → trust and safety checks → response → trace and persistence.
2. **Learning slice:** acquire a missing item, retain it as a hypothesis, evaluate independent evidence, accept or reject it, then demonstrate reuse after restart.
3. **Reasoning slice:** solve a small unfamiliar task with explicit premises, inference steps, uncertainty and counterexample handling.
4. **Planning/action slice:** decompose a bounded goal, propose actions, enforce permissions, execute only in a sandbox, verify results and recover from failure.
5. **Transfer slice:** reuse the same cognitive contracts and learned capabilities in at least two small applications with different data and task structures.
6. **Application slices:** expand language, coding, research and other applications only as clients of the same shared core.

Every slice is intentionally small. It may use simple or incomplete implementations of some capabilities, but must expose those limits honestly and keep the complete path testable.

### Shared architecture boundaries

- **Application adapters** define domain inputs, outputs, fixtures and evaluation criteria. They do not own a separate intelligence engine, durable memory or global learning policy.
- **Cognitive runtime** coordinates understanding, retrieval, reasoning, learning, planning and evaluation through versioned contracts.
- **Shared memory and knowledge** serve every application, with explicit context, provenance, epistemic status, rights and privacy metadata.
- **Trust and safety enforcement** validates evidence, rights, privacy, security, risk and permitted actions independently of generated content.
- **Independent control plane** enforces identity, permissions, budgets, sandbox boundaries, approval and shutdown. The cognitive runtime cannot grant itself authority or modify this plane.
- **Capability providers** such as Qwen remain replaceable and optional. Their outputs are candidates, not truth.
- **Observability and evaluation** capture request-to-result traces, retrieved evidence, provider use, decisions, policy outcomes, resource cost and actual test results.

### Cross-cutting safety and quality

Minimum trust controls are present in the first end-to-end slice, not postponed until the system becomes autonomous. Controls deepen with capability: data minimisation and classification, provenance, evidence-gated knowledge promotion, rights tracking, privacy lifecycle, least privilege, sandboxing, action authorisation, auditability, adversarial tests and human review for consequential use.

GDPR, HIPAA and other standards are treated as scoped requirements to map and assess for each deployment. A feature or passing test does not by itself establish legal compliance or certification.

### Deployment profiles

Quick BRAIN, full single-machine BRAIN-OS and distributed clusters remain deployment profiles of the same logical architecture. They are not separate products or separate intelligence engines. Do not expand to mobile or cluster autonomy until the single-machine vertical slices have demonstrated stable contracts, learning, security and recovery.

## 9. Definition of progress

Progress is demonstrated through increasingly unfamiliar, reproducible tasks, not by architecture diagrams or output fluency alone. Report capability boundaries, baselines, failures, resource cost, uncertainty and human intervention. Do not claim AGI, consciousness, robust autonomy or safe physical control without independent evidence appropriate to each claim.


## 10. Incremental application training and evaluation

A small application is a controlled environment for exercising and improving the shared OS. It is not a miniature standalone AI engine.

Each application package defines:
- a narrow task contract and representative user inputs;
- a small, versioned dataset or scenario set with source and rights metadata;
- expected outcomes, evaluation rules or an explicitly qualified human-review process;
- feedback signals and error categories;
- safety constraints and permitted tools;
- cold-start, warm-reuse, restart, provider-disabled and adversarial tests.

The application calls shared BRAIN-OS services. It must not create private durable intelligence or application-specific learning logic that duplicates the core. Learning is recorded in shared memory with domain/context tags and must be tested for transfer and for harmful cross-domain leakage.

The term **training** in this roadmap means controlled learning from examples, observations, feedback and validated outcomes. It does not imply fine-tuning Qwen or training a foundation model. Fine-tuning, if ever considered, is a separate governed research activity and cannot replace the shared cognitive learning loop.

## 11. Definition of a complete increment

An increment is complete only when all applicable checks pass:

1. A runnable end-to-end application path exists.
2. Unit, integration and end-to-end tests pass.
3. The actual request, response, trace and evidence can be inspected.
4. Shared-memory persistence and restart behaviour are tested where relevant.
5. External-model-enabled and provider-disabled behaviour are both measured.
6. Unsupported knowledge remains uncertain; evidence and provenance are traceable.
7. Privacy, rights, security and action permissions are enforced at the relevant boundaries.
8. Failure, timeout, malformed input, conflicting evidence and adversarial input have tests.
9. Regression tests show that earlier slices still work.
10. A benchmark reports quality, latency, resource use, failure rate and human intervention.
11. Known limitations and next improvements are documented.
12. No claim exceeds the evidence produced by the increment.

A green unit-test suite alone is not an end-to-end acceptance result. A fluent response is not evidence of learning, reasoning or correctness.
