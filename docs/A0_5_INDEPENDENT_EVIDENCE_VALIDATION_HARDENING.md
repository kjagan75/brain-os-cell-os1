# A0.5 — Independent evidence validation hardening

## Purpose
Harden the shared P4 evidence gate used by the cognitive orchestrator and optional provider adapters. Evidence verification remains an injected, independently operated boundary; the provider cannot validate its own output.

## Controls added
- Reject evidence without a source reference or supported source type.
- Reject system-inference evidence as independent support.
- Reject references that self-identify the candidate's provider, model, provider request ID or request ID.
- Deduplicate source references case-insensitively so the same source cannot be counted repeatedly.
- Enforce a configurable minimum number of distinct independent sources (default 1).
- Enforce a configurable maximum evidence batch size (default 20, hard maximum 100); overflow fails closed rather than silently truncating.
- Pass the original query to the evidence verifier so it can check relevance, not only authenticity.
- Catch resolver, verifier and evaluator failures and retain the candidate as a hypothesis.
- Preserve rejected evidence reasons, resolver errors, evaluator status and required-source count in the validation review.

## Promotion conditions
A candidate is promoted only when:
1. The resolver returns a bounded evidence set.
2. The required number of distinct evidence sources pass verification.
3. Every counted source is independent of the provider/model/request identifiers.
4. The verifier confirms authenticity and support, with no contradiction.
5. The deterministic evaluator passes.
6. Confidence is at least 0.8 and is bounded by the weakest verified source and evaluator score.

Otherwise the candidate remains a hypothesis with no promotable evidence references.

## Security boundary
The evidence policy does not itself fetch or authenticate the internet. The injected resolver and verifier must be independently trustworthy, use appropriate source allowlists and transport/security controls, and return source references grounded in actual retrieved evidence. Unit tests with fake verifiers prove policy behaviour and wiring only; they do not prove external source authenticity or legal correctness.

## Tests
`npm run test:brain-os-ingestion`

Added tests cover self-citation including provider request IDs, duplicate source references, minimum distinct-source thresholds, evidence batch overflow, unsupported/malformed evidence, query-aware verification, resolver failure, and configuration bounds.
