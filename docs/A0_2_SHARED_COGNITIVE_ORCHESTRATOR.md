# A0.2 — Shared cognitive orchestrator

## Objective
Connect the A0.1 contracts to one execution lifecycle. Every application submits a CognitiveRequest; one orchestrator coordinates shared memory, E004.2B classification/P3 retrieval, optional native task capabilities, optional external acquisition, evidence validation, retention and trace production.

## Implementation
- `brain-os/learning/cognitive-orchestrator.mjs`: application-neutral execution coordinator.
- `brain-os/learning/cognitive-orchestrator.test.mjs`: orchestration and policy tests.
- `brain-os/learning/sqlite-knowledge-access.mjs`: scope-aware access over the existing E004.1P store and E004.2B/P3 components.

No new database, model, search engine or application-specific intelligence engine is added.

## Lifecycle
1. Validate request and policy with A0.1.
2. Retrieve shared knowledge using application/principal/partition scope.
3. Reuse an exact validated answer when available.
4. Try the registered native capability for the task type.
5. Call an optional provider only when both provider and application policies permit it.
6. Treat provider output as untrusted and pass it through independent evidence validation.
7. Retain only when policy allows; absent independent evidence, retain as a hypothesis.
8. Return CognitiveResult and a redacted CognitiveTrace.

## Scope behavior
Scoped E004.1P retrieval filters records by an exact stored `metadata.cognitiveScope` match before classification/retrieval. Retention writes that scope. Legacy unscoped records are not visible to scoped requests. Relations are traversed only when both endpoints are visible in the same scope.

This is an application-level data partition boundary, not authentication. Caller-supplied actor/partition identifiers must be bound to a trusted identity by a host/control plane. Do not deploy a shared multi-user service until identity binding, authorization, deletion/export and adversarial isolation tests are complete.

## Trust and provider behavior
Provider use requires both `providerPolicy.mode === "allowed"` and `policy.allowExternalAcquisition === true`. A preferred-provider allowlist is enforced. Provider output is never trusted because it is fluent or cites itself. The default validator keeps it a hypothesis; promotion requires an independent validator returning validated status and non-empty evidence references. Retrieved context is explicitly marked `trust: "untrusted"`.

## Limitations
- Native capabilities are explicit bounded task handlers; this is not general reasoning.
- Existing Qwen adapter is not silently wired into the new orchestrator. It needs a tested provider wrapper preserving the untrusted-context boundary.
- No authentication, multi-tenant deployment guarantee, autonomous action execution or self-modifying behavior is claimed.
- Associative context is not itself a sufficient answer; only exact validated memory is reused as an answer.

## Validation
`node --test brain-os/learning/cognitive-orchestrator.test.mjs brain-os/learning/sqlite-knowledge-access.test.mjs`. The existing `test:brain-os-ingestion` command includes both suites.
