# BRAIN-OS — General Intelligence Architecture

**Status:** Proposed target architecture; not a claim of achieved AGI.  
**Date:** 2026-12-07  
**Branch:** `e004-1g-fair-comparison`  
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
Provide replaceable typed interfaces for language models, vision, speech, mathematics, code tools, scientific solvers, search, simulation, databases, robotics and other specialist systems. The cognitive core selects and evaluates capabilities; adapters do not own global goals or durable truth.

### 3.8 Action and execution
Separate proposal, authorisation, execution and verification. Tools and applications receive bounded typed requests with permissions, preconditions, deadlines, cancellation and result contracts. Log actions and outcomes.

### 3.9 Evaluation, safety and governance
Track task success, calibration, uncertainty, provenance, reproducibility, resource cost, regressions, unsafe requests and human interventions. Apply least privilege, sandboxing, audit logs, model/data versioning and explicit human approval for consequential actions.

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

## 8. Roadmap relationship and stretch goals

The canonical experiment sequence in [EXPERIMENT_ROADMAP.md](../docs/EXPERIMENT_ROADMAP.md) remains authoritative for E002–E008. Do not renumber or bypass existing experiments to accommodate long-term ambitions.

Immediate priority remains closing E004.1G abstraction-summary and cache correctness gates. E004.2 activation work follows only after those gates are complete and reviewed. Existing E005–E008 stages continue to cover knowledge improvement, collective intelligence, autonomous agent integration and real-world validation.

The following are **provisional post-E008 capability workstreams**, not approved numbered milestones or claims of implementation:

| Workstream | Intended outcome | Key evidence required |
|---|---|---|
| Model-independent generation | Useful structured/text/code/planning generation without an LLM | Quality, correctness, constraint and reproducibility tests with all LLM adapters disabled |
| Predictive world model | State prediction, causal hypotheses and counterfactual evaluation | Held-out prediction, intervention and model-revision tests |
| Multimodal capability | Grounded perception and generation across selected modalities | Cross-modal grounding, robustness and provenance tests |
| Quick BRAIN | Resource-bounded local instances | Offline task suite, memory/battery/thermal profiling, privacy and sync tests |
| Cluster foundation | Task graph, node registry, scheduler and typed RPC | Single-machine multi-process tests, deterministic replay and resource accounting |
| Autonomous cluster nodes | Local autonomy under delegated authority | Network partition, coordinator loss, malicious/invalid task and recovery tests |
| Master resilience | Standby or quorum coordinator failover | Failover, split-brain prevention, task deduplication and recovery evidence |
| Distributed knowledge | Versioned, selective knowledge exchange | Conflict resolution, provenance, privacy and zero-corruption tests |
| Intelligence grid | Dynamic cooperation across heterogeneous devices/clusters | Demonstrated improvement over single-node and naive parallel baselines |

These workstreams must be prioritised after the current core milestones and sized from measured results. They are stretch goals; no dates or AGI achievement are implied.

## 9. Definition of progress

Progress is demonstrated through increasingly unfamiliar, reproducible tasks, not by architecture diagrams or output fluency alone. Report capability boundaries, baselines, failures, resource cost, uncertainty and human intervention. Do not claim AGI, consciousness, robust autonomy or safe physical control without independent evidence appropriate to each claim.


## 10. Coding Chat application — interactive technical learning

A proposed post-language application will expose the same cognitive core through a persistent chat interface. Its first domain is TypeScript and Node.js software engineering.

The user can teach concepts, ask follow-up questions, provide code examples, correct explanations, request exercises and ask for sandboxed code changes. The system retrieves shared knowledge, tracks provenance and uncertainty, tests candidate understanding, retains reviewed corrections and uses verified compiler/test outcomes as evidence.

The chat application is an application adapter, not a second brain. It reuses P2 ingestion, E004.1P persistence, E004.2B classification, P3 associative retrieval, evidence review, correction and conflict analysis. The TypeScript compiler API, repository indexer and isolated test runner are specialist tools that report observations to the core.

"Training" means acquiring and improving BRAIN-OS knowledge and procedures. It does not mean training a new foundation LLM. A model-independent first version is feasible for grounded retrieval, structured teaching, exercises and constrained code transformations. An optional LLM adapter may improve fluency or code proposals later, but its output must be labelled and verified.

The proposed delivery gates are: (1) finish bilingual language acquisition; (2) acquire versioned official TypeScript/Node.js knowledge; (3) parse a purpose-built TypeScript repository; (4) deliver the chat MVP; (5) add user teaching, correction and held-out exercises; (6) add sandboxed code patches with compiler/test verification; and (7) evaluate on unfamiliar coding tasks before the existing E008 migration capstone.

The application must preserve the shared knowledge store, separate raw conversation history from trusted semantic knowledge, require approval for file changes, isolate execution, and report actual evidence and limitations. See [POST_LANGUAGE_CODING_CHAT_PLAN.md](../docs/POST_LANGUAGE_CODING_CHAT_PLAN.md).
