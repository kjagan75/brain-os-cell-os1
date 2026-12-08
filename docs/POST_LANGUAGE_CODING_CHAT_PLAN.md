# BRAIN-OS Coding Chat — post-language application plan

## Purpose

After P4.4B language-knowledge acquisition and evaluation are complete, build a chat application through which the user can teach, question, test and progressively improve BRAIN-OS's TypeScript and software-engineering knowledge.

The experience should feel familiar to an LLM chat product: persistent conversations, follow-up questions, code blocks, explanations, project context, and iterative tasks. The application is an interface to the existing BRAIN-OS cognitive core. It is not a new intelligence engine and must not own a separate knowledge database or learning pipeline.

The first learning domain is **TypeScript and practical Node.js software engineering**. Later domains can include Angular, testing, AWS Lambda/ECS, architecture and code migration.

## Feasibility and honest capability boundary

This is feasible as an incremental application and research project.

"Train BRAIN-OS" here means acquiring and improving durable knowledge and procedures from approved sources, examples, conversations, user corrections and verified coding outcomes. It does **not** mean training a new foundation LLM or changing billions of model parameters.

The first version can operate with BRAIN-OS retrieval, structured knowledge, rule-based reasoning, templates and constrained code transformations. An optional LLM adapter may later improve natural-language fluency or propose code, but:
- it is not required for the knowledge store or learning lifecycle;
- its output is labelled as externally generated and is not automatically trusted;
- BRAIN-OS remains responsible for provenance, checking, testing, retention and correction;
- the app must disclose when a capability depends on an external model.

A chat-shaped interface is achievable earlier than ChatGPT-level breadth. Do not claim equivalent open-ended coding ability until measured on held-out tasks.

## Architecture alignment

The application reuses:
- **P2 shared ingestion:** source and conversation observations enter through the same ingestion contracts.
- **E004.1P SQLite:** one durable store for approved knowledge, hypotheses, provenance, corrections and relationships.
- **E004.2B:** knowledge classification and epistemic status.
- **P3 associative retrieval:** retrieve connected TypeScript concepts, API facts, examples and project-specific knowledge.
- **P4.3D:** independent evidence review before a claim is promoted.
- **P4.3E:** persistence, relearning and append-only correction.
- **P4.3F:** competing claims and contradictions surfaced without guessing a winner.
- **E005/E007 capabilities as completed and validated:** improve knowledge and coordinate bounded tasks.
- **Existing execution/evaluation interfaces:** run type checks and tests in an isolated workspace and retain the results as evidence.

No coding-only brain, separate TypeScript database, alternate memory system or mandatory LLM is introduced. The chat UI and TypeScript parser/compiler are application and ingestion/tool adapters around the shared OS.

## What BRAIN-OS should learn

### Language and platform knowledge
- TypeScript syntax, types, interfaces, unions, generics, narrowing and decorators.
- JavaScript runtime semantics, modules, promises, async/await and error handling.
- Node.js APIs, package management, module resolution and runtime behaviour.
- TypeScript compiler configuration, project references, declaration files and build diagnostics.
- Testing concepts, test doubles, coverage, linting and static analysis.
- Framework and platform knowledge added in stages, initially Angular and Node.js services.

### Software-engineering knowledge
- Design principles, patterns, architecture boundaries and trade-offs.
- API contracts, validation, error handling, security and observability.
- Refactoring and behavior-preserving migration patterns.
- Performance, concurrency, reliability and deployment concerns.
- Known anti-patterns, failure modes and corrective techniques.

### Project-specific knowledge
- Repository structure, packages, dependencies and entry points.
- Symbols, imports, call graphs, API routes and data flow.
- Existing conventions, architectural decisions and test expectations.
- User-approved project rules and corrections.
- Proven code changes and their type-check/test evidence.

Keep general language knowledge separate from project-specific facts by metadata and scope, not by creating another cognitive engine or knowledge database.

## Knowledge acquisition sources

Use source adapters and a versioned source registry. Prioritise:
1. Official TypeScript handbook and compiler/API documentation.
2. Official Node.js documentation.
3. Official Angular documentation when Angular is in scope.
4. Public, appropriately licensed example repositories and test suites.
5. User-provided explanations, code snippets, decisions and corrections.
6. BRAIN-OS's own sandboxed experiments and verified execution outcomes.

For every external source, record URL, version/revision, retrieval date, licence/terms, checksum where practical, and exact evidence locator. Verify usage and redistribution rights before bulk ingestion. Do not scrape restricted content or ingest employer-confidential code. User-owned private repositories may be used only with explicit user authorisation and an agreed scope.

## Chat interaction model

Each conversation turn follows a traceable lifecycle:

1. Capture the user's message and selected project/workspace context.
2. Classify intent: explain, teach, ask, debug, review, design, implement, test, correct or assess.
3. Retrieve relevant knowledge and prior approved project context from the shared store.
4. Identify missing facts and uncertainty; ask a focused question when necessary.
5. Form a response or bounded coding plan.
6. For code changes, produce a patch in a sandboxed workspace, not directly in a live project.
7. Run applicable formatting, lint, TypeScript compiler and automated tests.
8. Compare actual results with expected behaviour and report failures honestly.
9. Present answer, code diff, evidence, test output and unresolved assumptions.
10. Offer knowledge candidates for retention. User corrections and verified outcomes are recorded with provenance; they do not silently overwrite prior knowledge.

The user can explicitly teach a concept, ask BRAIN-OS to explain it back, provide a counterexample, set an exercise, ask for a code change, and then review whether the system learned the right lesson.

## Application experience

- Chat sessions with persistent history and project/workspace selection.
- Streaming-style response presentation where supported by the runtime.
- Markdown, syntax-highlighted TypeScript snippets, diffs and diagnostic output.
- Attach or select files/repositories within an explicit permission boundary.
- "Teach BRAIN-OS" flow for concepts, examples, rules and corrections.
- "Quiz/test understanding" flow that generates a fresh exercise and checks the answer.
- "Apply to workspace" flow that requires explicit approval before file changes.
- Evidence panel showing source, confidence/status and whether a claim is a hypothesis or reviewed knowledge.
- Test panel showing exact commands, exit codes and relevant output.
- Knowledge review screen to accept, reject or correct proposed durable knowledge.

A chat transcript is episodic context, not automatically trusted semantic knowledge. The system must distinguish what the user said, what a source documents, what a tool executed, and what a reviewer approved.

## TypeScript code understanding and execution

Use the TypeScript compiler API (and parser/tooling appropriate to the repository) to build structured facts from source code:
- AST nodes, declarations, imports/exports and symbol/type information;
- references and dependency relationships;
- compiler diagnostics and configuration;
- test files and observed test outcomes;
- controlled repository summaries and change impact.

Treat code parsing as an adapter that supplies observations to shared BRAIN-OS knowledge. Do not confuse an AST or call graph with understanding.

Code execution must be isolated:
- disposable workspace or container;
- no production credentials or unrestricted network by default;
- explicit allowlist for commands and dependencies;
- CPU, memory, time and file-system limits;
- no destructive actions without approval;
- inspect diffs before applying changes;
- record commands, environment, tool versions and outputs.

## Delivery sequence

### CHAT-0 — Core readiness gate
- Complete P4.4B source acquisition, bilingual mapping, runtime integration and held-out evaluation.
- Confirm the shared knowledge store, evidence lifecycle and retrieval APIs are stable enough for another domain.
- Record any E005/E007 capability gaps; do not assume a milestone is complete from a passing unit test alone.

### CHAT-1 — TypeScript knowledge acquisition
- Register official TypeScript and Node.js sources and verify their terms.
- Build versioned documentation and example loaders.
- Extract concepts, definitions, API signatures, examples, diagnostics and links between concepts.
- Ingest through shared P2/E004.2B into E004.1P.
- Preserve source/version and unresolved or conflicting claims.
- Test deterministic import, idempotency, provenance and correction.

### CHAT-2 — TypeScript codebase understanding
- Integrate the TypeScript compiler API as a read-only analysis adapter.
- Index a small purpose-built TypeScript repository.
- Extract modules, symbols, types, imports, references and tests.
- Connect code facts to general TypeScript knowledge in P3 retrieval.
- Evaluate answers against known repository questions.

### CHAT-3 — Chat application MVP
- Build a TypeScript web client and Node.js/TypeScript service layer.
- Add sessions, messages, project context, streaming/polling response contract and citations/evidence.
- Route every turn through the BRAIN-OS cognitive core.
- Support explain, ask, teach, quiz and debug modes.
- Persist conversations and knowledge using the existing shared storage contracts.
- Show capability boundaries and unresolved questions.

### CHAT-4 — Interactive learning loop
- Let the user teach concepts and provide examples/corrections.
- Convert them into candidate knowledge with source type and provenance.
- Ask BRAIN-OS to explain the concept back and solve a fresh held-out exercise.
- Compare the answer with expected results and independent evidence.
- Promote only reviewed or sufficiently verified knowledge according to policy.
- Test retention across process restart and correction of previously learned mistakes.

### CHAT-5 — Safe coding workspace
- Read an explicitly selected repository.
- Propose code changes as reviewable patches.
- Run TypeScript checks, lint and tests in isolation.
- Explain the diff and map each change to requirements and evidence.
- Require approval before applying changes or running consequential commands.

### CHAT-6 — Coding capability evaluation
- Use held-out TypeScript tasks not used during acquisition.
- Include explanation, bug diagnosis, type errors, refactoring, API implementation and test-writing tasks.
- Compare BRAIN-OS-only, optional-model-assisted and conventional baseline results.
- Measure correctness, test pass rate, regression rate, unsupported claims, source grounding, user corrections, time/cost, retention and transfer to an unfamiliar repository.
- Include adversarial and ambiguous requirements; report failures as well as successes.

### CHAT-7 — First real project
- Use a purpose-built Node.js/TypeScript service as the first end-to-end project.
- Progress to the existing E008 Lambda-style API to ECS/Fargate migration validation only after the MVP and safety gates pass.
- Preserve external behaviour and demonstrate test-backed changes.
- Do not use employer-confidential source code or production systems.

## Acceptance criteria

The chat application is not accepted merely because messages appear on screen. It must demonstrate:
- every answer turn is traceable to retrieved knowledge, source evidence, a deterministic procedure, a tool result, or an explicitly labelled optional model;
- user teaching creates candidate knowledge with provenance, not unreviewed global truth;
- a correction creates an auditable new version and preserves the old record;
- learned TypeScript facts survive restart and are retrieved in later sessions;
- the system can explain a previously taught concept and pass a fresh held-out exercise;
- project-specific answers cite the actual repository files/symbols used;
- code proposals are checked with the TypeScript compiler and relevant tests;
- unsafe or unapproved actions are blocked;
- evaluation reports baseline, successes, failures, uncertainty and resource use;
- the same shared BRAIN-OS cognitive core and E004.1P knowledge store are used throughout.

## Initial scope and non-goals

Start with TypeScript and Node.js fundamentals, one small repository and a single-user local chat application. Add Angular, AWS, multi-user access, remote execution and cluster scheduling only after the core experience is measured.

This phase does not train a foundation model, promise ChatGPT-level open-domain fluency, autonomously modify production repositories, or prove general intelligence. It is a practical test of whether BRAIN-OS can acquire, retain, retrieve, apply and improve a technical knowledge domain through an interactive interface.

## Planning estimate

Indicative engineering effort after the language readiness gate:
- CHAT-1: 1–3 days
- CHAT-2: 2–4 days
- CHAT-3: 2–4 days
- CHAT-4: 2–4 days
- CHAT-5: 2–4 days
- CHAT-6: 2–3 days
- CHAT-7: 2–4 days

Estimated total: 13–26 engineering days, excluding major architecture redesign, large-scale corpus curation or external-model integration. Re-estimate after CHAT-1 and CHAT-3; these are planning ranges, not delivery commitments.
