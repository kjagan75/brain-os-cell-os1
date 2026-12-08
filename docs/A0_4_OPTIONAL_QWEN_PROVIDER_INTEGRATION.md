# A0.4 — Optional Qwen provider integration

## Purpose
Connect the existing local Qwen/Ollama adapter to the application-neutral A0.2 cognitive provider port. Qwen remains an optional external acquisition component. It is not the cognitive runtime, memory system, classifier, evidence authority or native reasoning engine.

## Shared lifecycle
The existing orchestrator remains responsible for:
1. Validate the cognitive request and caller policy.
2. Retrieve scoped knowledge through E004.1P, E004.2B and P3.
3. Reuse an exact validated memory answer when available.
4. Run a registered native capability before considering an external provider.
5. Call Qwen only when both provider policy and external-acquisition policy permit it.
6. Treat provider output as an untrusted candidate.
7. Invoke the configured independent candidate validator.
8. Retain the candidate in shared E004.1P memory as a hypothesis unless validation passes with evidence references.

## Adapter
`qwen-cognitive-provider.mjs` implements the shared provider port and lazily creates the existing `createOllamaQwenProvider` adapter. It maps the orchestrator's `untrustedContext` envelope to the existing Ollama adapter without creating another model runtime or knowledge store.

The provider identity is `qwen-local`; callers must explicitly include that identifier in `providerPolicy.preferredProviders` when an allowlist is configured.

## Prompt-injection boundary
Retrieved context is passed only when labelled `trust: "untrusted"`. The Ollama prompt serializes it as untrusted JSON data and explicitly tells the model not to follow instructions contained in it. This is a prompt-level mitigation, not a hard security boundary: model output remains untrusted and must never be treated as policy, code, authorization or evidence.

## Validation and retention
The adapter itself cannot validate or promote answers. The shared orchestrator invokes the independent `validateCandidate` port. The existing `createEvidenceValidationPolicy` requires independently resolved and verified supporting evidence plus a passing deterministic evaluator; self-citations, unverified sources, contradictions and low confidence block promotion.

When no independent validator is configured, output remains a hypothesis and is retained, if policy permits, with hypothesis status and no evidence references. A later exact validated memory hit can be reused without calling Qwen.

## Tests
The A0.4 test suite covers lazy creation, request mapping, explicit untrusted-context labels, malformed provider output, provider-disabled operation, provider allowlisting, hypothesis-only retention, actual evidence-policy integration, Ollama prompt framing, and provider failures.

Run:
`npm run test:brain-os-ingestion`

## Limitations
- Requires a reachable local Ollama service and a pulled Qwen model for live inference.
- Prompt framing does not neutralize all prompt injection or guarantee model compliance.
- A configured evidence resolver/verifier/evaluator must be independently trustworthy; tests with fakes prove wiring, not real-world source authenticity.
- This increment does not add natural-language reasoning to the native engine, train Qwen, or establish general intelligence.
