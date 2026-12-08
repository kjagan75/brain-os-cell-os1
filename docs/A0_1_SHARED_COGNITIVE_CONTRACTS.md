# A0.1 — Shared cognitive contracts

## Purpose
Define one versioned boundary used by every BRAIN-OS application. Chat, Thirukkural, coding, research and future robotics applications submit the same request shape and consume the same result and trace shapes. Applications remain thin adapters; they do not own separate durable memory or cognitive engines.

## Existing components reused
- E004.1P remains the shared SQLite knowledge persistence implementation.
- E004.2B remains the knowledge classification model, including kinds, epistemic statuses, confidence, provenance and evidence references.
- P3 associative retrieval remains a retrieval capability.
- Existing Qwen acquisition remains an optional provider adapter, not the cognitive contract or source of truth.

A0.1 adds no database, graph, model, retrieval algorithm or reasoning engine.

## Contract files
- `brain-os/contracts/cognitive-contracts.mjs`: versioned runtime validators.
- `brain-os/learning/cognitive-contracts.test.mjs`: contract boundary tests.

The contract version is currently 1. Breaking shape changes require a new version and an explicit compatibility/migration plan.

### CognitiveRequest
Carries request identity, application identity, actor and partition scope, task type/input, policy, provider policy and optional deadline/context reference. Task input must be JSON-compatible and bounded in nesting depth.

### CognitiveContext
Carries the same request and scope identity, retrieved shared-knowledge references, evidence references and explicitly marked untrusted inputs. Knowledge epistemic states map to existing E004.2B states. Presence of an evidence record does not mean it is verified.

### CognitiveResult
Carries status, epistemic status, source path, output, confidence (when available), evidence references and limitations. A fluent output or provider response cannot set itself to validated.

### CognitiveTrace
Carries stage outcomes, timestamps, component versions and knowledge references. It intentionally excludes raw prompts, raw provider payloads and secrets; implementations should emit redacted summaries and references.

### CognitivePolicy and provider policy
External acquisition and retention are explicit booleans. Evidence is required for promotion by default in application policy. Provider mode is either `disabled` or `allowed`; a disabled provider cannot have a preferred provider list.

## Scope and security limitation
The contract requires `applicationId`, `principalId` and `partitionId` to match across request and context. This is a boundary definition, not proof that the current E004.1P SQLite adapter enforces multi-user partition isolation. A0.2 must add and test enforcement in the memory adapter before shared/multi-user deployment. Do not treat caller-supplied scope strings as authentication.

Untrusted provider or retrieved content must remain data, never policy or executable instructions. The contract labels untrusted inputs; orchestration and provider adapters must preserve that separation.

## Validation
Run `node --test brain-os/learning/cognitive-contracts.test.mjs`. The existing `test:brain-os-ingestion` script already runs `brain-os/learning/*.test.mjs`, so this suite is included in that existing CI test command without adding a separate workflow.

## Out of scope for A0.1
- Replacing the current chat runtime.
- Implementing the cognitive orchestrator.
- Adding tenant authentication or claiming database-level scope enforcement.
- Implementing independent evidence resolvers.
- Adding a new memory store or separate application engines.
