# A0.7 — Chat application on the shared cognitive runtime

## Objective
Turn the terminal chat into a thin BRAIN-OS application adapter. Chat must use the same application-neutral orchestrator, scoped E004.1P memory, E004.2B classification, P3 retrieval, evidence gate and optional provider boundary as other applications. It must not own a separate answer engine or memory lifecycle.

## Runtime composition
`brain-os/learning/chat-application.mjs` composes:
- `createSqliteBrainOsKnowledgeAccess` over the existing E004.1P store;
- `createCognitiveOrchestrator` for the shared request lifecycle;
- `createQwenCognitiveProvider` as an optional, lazy Qwen/Ollama adapter.

The application creates a versioned `CognitiveRequest` with application ID `chat`, invokes the shared runtime and returns the actual `CognitiveResult` and `CognitiveTrace`. The CLI renders status, epistemic status, source, answer, evidence references, limitations and trace ID. It does not convert an uncertain result into an answer.

## Provider and trust behaviour
- Qwen is disabled by default in the terminal. Set `BRAIN_OS_ALLOW_QWEN=1` to enable local Qwen acquisition.
- Provider acquisition still requires both shared request policy and provider policy.
- Provider output remains a hypothesis unless an independent evidence validator is explicitly configured.
- The CLI does not configure an evidence resolver by default; therefore Qwen-generated answers remain hypotheses.
- Retrieved context is passed only through the existing adapter's explicit untrusted-context boundary.
- Terminal output strips ANSI escape sequences and control characters from untrusted answer text. This is display hygiene, not proof that model content is true or safe.

## Feedback
The CLI accepts:
`/feedback useful|incorrect|incomplete [comment]`

Feedback is stored in the same E004.1P store as a scoped `observation` with `user_input` provenance and hypothesis status. It is not automatically converted into a fact, used as independent evidence, or promoted to validated knowledge. A future learning increment must evaluate feedback, resolve contradictions and require independent evidence before changing trusted knowledge.

When a host identity resolver is configured, feedback scope is resolved again through that host port; it does not trust the request's caller-asserted principal or partition. The resolver must be backed by authenticated host/session identity.

## Local development and production
The terminal CLI is explicitly a local-development interface. Its default principal and partition values are local placeholders and may be overridden with:
- `BRAIN_OS_LOCAL_PRINCIPAL_ID`
- `BRAIN_OS_LOCAL_PARTITION_ID`

These values are not authentication. The CLI refuses to start when `NODE_ENV=production`; a production application must supply an authenticated host identity resolver and set `requireTrustedIdentity: true` when constructing the shared runtime.

## Run
```bash
npm run brain-os:chat
```

Provider disabled by default:
```bash
npm run brain-os:chat
```

Enable optional local Qwen:
```bash
BRAIN_OS_ALLOW_QWEN=1 npm run brain-os:chat
```

Set `BRAIN_OS_DB_PATH` to select the local E004.1P SQLite database path. Ollama must be running and the configured model must be available when Qwen is enabled.

## Validation
The A0.7 test file covers:
- provider-disabled uncertainty and no external call;
- Qwen acquisition routed through the shared orchestrator and retained as a hypothesis;
- feedback persisted as an observation, never auto-promoted;
- feedback request/rating validation;
- production construction requiring a trusted identity resolver;
- trusted identity scope applied to both retrieval and feedback retention;
- real E004.1P SQLite persistence and exact validated-memory reuse after reopening the database without a second provider call.

Run:
`npm run test:brain-os-ingestion`

## Limitations
This increment creates the terminal chat adapter, not a production multi-user chat service. It does not add authentication, UI/session management, network/API serving, production authorization, encryption, secret management or prompt-injection isolation. The CLI's local identity is not secure for multi-user deployment. Qwen output without an independent validator remains a hypothesis. User feedback is recorded but not yet used to alter trusted knowledge. No claims of general natural-language reasoning, AGI or translation accuracy are made.
