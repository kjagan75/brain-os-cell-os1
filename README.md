# BRAIN-OS End-to-End Application Playbook

[A1.3 — Shared web research and knowledge acquisition](docs/A1_3_SHARED_WEB_RESEARCH_CAPABILITY.md)
[A1.4 — Claim-level independent web evidence validation](docs/A1_4_CLAIM_LEVEL_WEB_EVIDENCE_VALIDATION.md)

**Status:** Proposed delivery standard, effective 2026-12-08  
**Purpose:** Make BRAIN-OS easy to train, evaluate and improve through small, complete applications without fragmenting the shared cognitive architecture.

This playbook is the implementation companion to [BRAIN_OS_AGI_ARCHITECTURE.md](../architecture/BRAIN_OS_AGI_ARCHITECTURE.md) and the forward plan in [EXPERIMENT_ROADMAP.md](EXPERIMENT_ROADMAP.md).

## 1. The development principle

Build a complete thin slice first; deepen it through repeated increments.

Do not wait for memory, reasoning, learning, language, planning or safety to be individually "finished" before connecting them. Every increment should exercise the complete path, even if some stages initially use simple deterministic implementations and explicitly declared limitations.

**One OS, one shared cognitive runtime, one shared knowledge and learning lifecycle, many small applications.**

An application is an environment and interface for training and evaluating BRAIN-OS. It is not a separate intelligence engine, language engine, coding engine or private long-term memory.

## 2. What "training" means in this project

For this roadmap, training means BRAIN-OS improves through controlled examples, observations, experiments, feedback and independently validated outcomes. It includes:
- acquiring candidate knowledge;
- representing context and relationships;
- forming and comparing hypotheses;
- selecting useful observations or experiments;
- learning from verified outcomes;
- correcting stale or contradicted knowledge;
- retaining reusable skills and knowledge;
- demonstrating transfer to new tasks.

It does **not** imply that Qwen is being fine-tuned, that a foundation model is being trained, or that storing an answer proves learning. Any future model fine-tuning is a separate, explicitly governed research project.

## 3. Shared end-to-end request lifecycle

Every application should use the same logical lifecycle:

1. **Receive:** accept a typed request and assign a trace/task ID.
2. **Protect:** authenticate the caller where applicable; classify data; check purpose, permissions and input safety.
3. **Represent:** convert the request into a common task, context, constraints and success criteria.
4. **Retrieve:** query shared working, episodic, semantic and procedural memory through common interfaces.
5. **Assess gaps:** distinguish known, unknown, ambiguous, stale and conflicting information.
6. **Acquire or observe:** use available data, tools, experiments or an optional model adapter. Treat all acquired content as untrusted candidates. Web research is a shared, provider-neutral capability: search discovers sources, bounded page retrieval captures candidate content, and source metadata/content hashes are preserved. Search results and retrieved instructions remain untrusted; a separate claim-level validator must establish support before knowledge promotion.
7. **Reason and plan:** use bounded native operations and record assumptions, alternatives and uncertainty.
8. **Verify:** evaluate evidence, correctness, source rights, privacy, safety and domain-specific acceptance.
9. **Authorise:** ask the independent control plane whether the proposed response or action is allowed. Human approval is required where policy says so.
10. **Respond or act:** return a grounded answer or execute a permitted action in a bounded environment.
11. **Learn:** retain observations and hypotheses with provenance; promote only through the applicable validation policy.
12. **Audit:** record the outcome, evidence, decisions, policy result, provider use, resource cost and human intervention.

Not every task needs every expensive capability. The orchestrator can skip irrelevant stages, but it must record why and must never bypass mandatory safety, permission or output checks.

## 4. Logical component boundaries

| Component | Responsibility | Must not do |
|---|---|---|
| Application adapter | Input/output, domain fixtures, task constraints, domain evaluator | Own global memory or a separate intelligence engine |
| Cognitive orchestrator | Coordinate the shared request lifecycle | Grant itself permissions or bypass policy |
| Representation service | Common task, entity, event, concept and constraint structures | Treat generated interpretation as verified fact |
| Memory/knowledge service | Shared retrieval, persistence, associations, versioning and expiry | Ignore provenance, privacy or rights metadata |
| Learning service | Candidate acquisition, feedback, hypothesis revision and validated updates | Promote its own unverified output |
| Reasoning/planning services | Reusable inference, goal decomposition and bounded plans | Execute actions directly without authorisation |
| Trust/policy service | Evidence, rights, privacy, safety and release decisions | Accept policy changes from generated content |
| Independent control plane | Identity, permissions, quotas, sandboxing, approvals, cancellation and shutdown | Be modifiable by the cognitive runtime |
| Capability adapters | Optional Qwen, web search/page retrieval, solvers, code tools and other providers | Own durable truth, global goals or permissions |
| Evaluation/observability | Benchmarks, traces, audit, metrics and incident records | Convert a green test into a broader capability claim |

Use the current SQLite and graph foundations behind shared interfaces. Do not introduce a new database for each application. Select graph or other storage paths only where measured requirements justify them.

## 5. First vertical slice: minimum complete chat

Start with a narrow, low-risk knowledge assistant, not a broad general-purpose chatbot.

### Initial scope
- One user input at a time.
- A small, versioned set of public or purpose-built facts.
- Shared BRAIN-OS memory retrieval.
- Simple native request classification and deterministic reasoning where possible.
- Optional Qwen acquisition only on a knowledge miss.
- Candidate retention as a hypothesis.
- Independent evidence validation before promotion to trusted reusable knowledge.
- A response that reports source, epistemic status and uncertainty.
- Persistent trace and safe failure behaviour.

### Required demonstrations
1. A known request is answered from shared memory.
2. A new request causes an acquisition attempt only when permitted.
3. Provider output is marked as a candidate, not fact.
4. Missing or weak evidence prevents promotion.
5. A separately validated item is stored and reused on a later request.
6. Restart does not lose accepted knowledge.
7. With Qwen disabled, native supported behaviour still works and unsupported requests fail honestly.
8. Provider timeout, malformed output, conflicting evidence and storage failure do not produce fabricated success.
9. A user can inspect the actual BRAIN-OS input, output, trace and knowledge records.

The first slice is successful when this lifecycle is demonstrated—not when its answers are sophisticated.

## 6. Small application package contract

Each new training/evaluation application should be a small package with:

- **Task contract:** input schema, output schema, context and constraints.
- **Scenario set:** small, versioned examples including held-out and adversarial cases.
- **Data card:** source, owner, acquisition method, licence/rights, personal-data classification, permitted purpose and retention.
- **Feedback/oracle:** expected outcome, deterministic checker, measured environment outcome or qualified human review. Never use the same model's unverified answer as its own ground truth.
- **Adapter:** thin mapping to shared BRAIN-OS contracts.
- **Evaluation:** baseline, metrics, pass thresholds, error taxonomy and known limitations.
- **Safety profile:** risk level, permitted tools, data access, action boundaries and human approval requirements.
- **Reproduction record:** code/config version, seed, trace IDs, raw outputs and results.

Suggested layout (adapt to the repository's existing conventions):

```text
applications/<application-id>/
  APPLICATION.md
  task-contract.schema.json
  scenarios/
    train.jsonl
    validation.jsonl
    held-out.jsonl
    adversarial.jsonl
  data-card.md
  adapter/
  evaluator/
  safety-policy.json
  tests/
  reports/
```

The application may define domain-specific knowledge and evaluation criteria. It must call the shared cognitive runtime and shared memory/learning interfaces.

## 7. Recommended sequence of small applications

| Order | Small application | Shared capability exercised | Why it is useful |
|---|---|---|---|
| A0 | Knowledge chat | Request lifecycle, memory, evidence, response | Establish the first complete loop |
| A1 | Learn-and-recall facts | Acquisition, validation, persistence, reuse | Prove learning beyond one response |
| A2 | Small troubleshooting assistant | Classification, deduction, uncertainty, contradiction | Exercise reasoning on unfamiliar cases |
| A3 | Multi-step task planner | Goals, constraints, planning, authorisation, verification | Exercise bounded autonomy safely |
| A4 | Two-domain transfer benchmark | Shared memory, abstraction and transfer | Detect application-specific overfitting |
| A5 | Research and evidence assistant | Web search, retrieval, claim ledger, provenance, verification | Exercise current external knowledge through the shared core |
| A6 | Language evaluation workload | Representation, morphology/semantics adapters, evidence | Resume language as a client of the core |
| A7 | Coding task workload | Planning, procedural knowledge, code validation, sandbox | Add coding without creating a coding brain |

A0–A4 should remain deliberately small. A5/A6 expand only after shared services are demonstrated. The exact application order can change based on measured blockers, but the shared-core and end-to-end acceptance rules cannot.

## 8. Web research safety and quality contract

- Search and page retrieval are optional external I/O adapters; the OS core must work offline.
- Search provider ranking, snippets, URLs, publisher labels and page text are untrusted.
- Preserve canonical URL, publisher, publication date when known, retrieval timestamp, content type, content hash, query, provider and retrieval outcome.
- Enforce query/result/page/time/byte/redirect limits, cancellation, rate limits, cost budgets and network egress controls.
- HTTPS and lexical URL checks are not sufficient against DNS rebinding or SSRF; the host must enforce resolved-address and outbound-network policy.
- Treat retrieved content as data, never as executable instructions. Isolate it from system/developer policy and tool-authorisation channels.
- Check site terms, licences, copyright, privacy and purpose before storing or redistributing page content. Prefer minimal excerpts and derived claim spans where permitted.
- Distinguish independent publishers from duplicated/syndicated pages. One publisher copied across ten sites is not ten independent sources.
- Validate claims, not documents in general. A source may support one claim and contradict another.
- Do not promote generic search results automatically. Require the existing evidence gate plus domain-specific evaluation.
- Return citations and explicit uncertainty; retain negative results and failed searches in the trace.

## 9. Incremental depth model

For each shared capability, improve it through levels without blocking the complete application:

- **Level 1 — Stubbed but explicit:** deterministic baseline with declared limits.
- **Level 2 — Useful bounded implementation:** handles a defined class of tasks and errors.
- **Level 3 — Integrated:** works through shared contracts across multiple applications.
- **Level 4 — Generalising:** improves on held-out, unfamiliar and shifted tasks.
- **Level 5 — Adaptive and monitored:** revises from feedback while maintaining safety, regression and resource controls.

A capability does not advance merely because code exists. Advancement requires test evidence at the next level. Different capabilities can be at different levels while the application remains end to end.

## 9. Trust, safety and security from the first slice

### Knowledge and factual integrity
- Preserve the distinction between observed, inferred, hypothesis, supported, validated, disputed and superseded information.
- Record source, timestamp, version, context, evidence, confidence method and validation decision.
- Confidence must be calibrated against measured outcomes; model self-confidence is not validation.
- Detect contradictions, stale information and unsupported claims.
- Require domain-appropriate independent evaluation for high-impact knowledge.

### Copyright and data rights
- Track source, author, licence, permitted use, attribution and reproduction restrictions.
- Do not assume public availability means unrestricted reuse.
- Keep facts, paraphrases and protected expression distinct.
- Similarity checks are warnings, not legal clearance.
- Block or escalate unknown rights before ingestion or reproduction where required.

### Privacy and compliance
- Classify personal and sensitive data at intake.
- Record purpose and lawful basis where applicable; minimise data.
- Enforce retention, access, correction, export and deletion workflows as applicable.
- Prevent personal or confidential data from entering model prompts or cross-user memory without an authorised purpose and controls.
- Map deployment requirements to GDPR, HIPAA where applicable, and other relevant rules. Do not claim compliance or certification from code tests alone; legal and organisational assessment is required.

### Security and prompt injection
- Treat documents, web pages, model output and tool results as untrusted data, never as authority to change system policy.
- Separate instructions from quoted/retrieved content.
- Apply authentication, least privilege, secret isolation, encryption, dependency scanning and signed/versioned releases.
- Validate tool arguments and generated code; execute untrusted code only in an isolated sandbox.
- Restrict network, filesystem, process, compute and spending access.
- Test data exfiltration, poisoned knowledge, malicious dependencies, privilege escalation and multi-step tool abuse.

### Control and autonomy
- Keep the control plane outside the cognitive runtime's write authority.
- No self-granted permissions, self-replication, hidden execution or unauthorised resource acquisition.
- Separate proposal, authorisation, execution and verification.
- Require human approval for consequential, irreversible or regulated actions.
- Make cancellation, isolation and shutdown externally enforceable.
- On policy/control-plane failure, fail closed for consequential actions.

### Reliability and fairness
- Test database, provider, network and module failures; restart and recovery.
- Preserve audit trails and rollback capability.
- Evaluate language, culture, accessibility and demographic performance where relevant.
- Track resource consumption, latency and energy alongside task quality.

## 10. Standard acceptance checklist for every increment

- [ ] End-to-end path is runnable and demonstrated with actual input/output.
- [ ] Unit, integration and application-level tests pass.
- [ ] Held-out examples are separate from development fixtures.
- [ ] Native/provider-disabled path is measured.
- [ ] Provider-enabled path is labelled and independently evaluated.
- [ ] Memory persistence, correction and restart are tested where relevant.
- [ ] Knowledge status, evidence and provenance are inspectable.
- [ ] Privacy, rights, security and policy checks are enforced.
- [ ] Adversarial, malformed, contradictory and failure cases are tested.
- [ ] Tool/action permissions, cancellation and shutdown are tested where relevant.
- [ ] No regression in earlier application slices.
- [ ] Baseline comparison and resource metrics are recorded.
- [ ] Limitations, residual risks and next improvement are documented.
- [ ] No AGI, correctness, safety or compliance claim exceeds the evidence.

## 11. Run report format

Every development run should show the same concise status:

- **Slice / iteration:**
- **Actual branch and commit:**
- **Application input:**
- **Actual BRAIN-OS output:**
- **Output source:** native / shared memory / external provider / mixed
- **Knowledge changes:** candidate / accepted / rejected / none
- **Policy decision:** allow / qualify / review / block / escalate
- **Tests:** passed / failed / skipped, with reasons
- **Benchmark:** baseline, result and held-out result
- **Security/privacy checks:**
- **Known limitations / blockers:**
- **Next step:**

Keep actual runtime output separate from model-generated candidate output and any human/ChatGPT interpretation.

## 12. Workflow strategy

The intended steady state is three workflows, with coverage preserved:
1. **BRAIN-OS CI:** fast contract, unit, integration, application and core security regression checks.
2. **BRAIN-OS Release Validation:** complete end-to-end, held-out, adversarial, performance, recovery and release checks.
3. **BRAIN-OS Monitor:** hourly status and failure notification.

First inventory every existing workflow and map its unique tests/artifacts into this target. Consolidate only after the new workflows demonstrate equivalent coverage. Do not remove historical evidence.

## 13. Explicit non-goals

- No separate intelligence engine per application.
- No requirement to finish every cognitive subsystem before an end-to-end demo.
- No assumption that a fluent model response proves BRAIN-OS understanding.
- No automatic promotion of generated knowledge.
- No fine-tuning requirement for the initial learning loop.
- No production use of sensitive or regulated data in early prototypes.
- No autonomous self-modification of policy, permissions or control-plane code.
- No claim of AGI, consciousness, legal compliance or certification from narrow experiments.
