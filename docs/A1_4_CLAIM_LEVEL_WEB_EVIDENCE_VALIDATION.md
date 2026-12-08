# A1.4 — Claim-level independent web evidence validation

**Status:** Implemented; PR #51 open/draft; CI run #162 passed on 2026-12-08.

## Objective

Strengthen the shared P4 evidence gate for web-derived claims. A1.3 discovers and retrieves candidate sources; A1.4 adds a reusable policy that evaluates each claim against independently resolved evidence. It is not a new research engine, memory, or intelligence core.

## Shared architecture

`application → shared cognitive orchestrator → web research capability → claim-level P4 validation → shared trust/evidence result → existing controlled-learning policy`

The application supplies the research task. The shared validator receives a proposed claim and independently resolved source records. No source, model, search provider, or validator may validate itself. This increment does not persist or promote evidence.

## Claim-level evidence contract

Each resolved source must include:
- stable source reference and canonical public HTTPS URL;
- publisher identity and publisher ID;
- source-lineage ID and independence key, so syndicated copies and multiple URLs from one reporting lineage count once;
- SHA-256 content hash;
- publication and retrieval timestamps;
- exact claim span with offsets and quoted text.

The independent verifier must explicitly report:
- publisher/source authentication;
- content-integrity verification;
- claim relevance;
- whether the source supports or contradicts the claim;
- confidence.

A domain evaluator must separately pass. Generic confidence, search ranking, snippets, publisher labels, model citations and fluent summaries are never sufficient.

## Freshness and conflict policy

- Publication and retrieval times must be parseable and not materially future-dated.
- Evidence older than the configured maximum age is rejected; the default is 365 days. Applications handling volatile facts should set a shorter interval.
- Missing lineage, publication time, hash or claim span fails closed.
- Duplicate lineage/independence keys do not count as separate sources.
- Any authenticated, integrity-checked, claim-relevant contradiction blocks validation, even if other sources support the claim.
- Require at least two independent source lineages by default and confidence of at least 0.8.
- Resolver, verifier and evaluator failures remain hypotheses and are reported in the review record.

## Output and learning boundary

A validated result includes exact claim evidence references and spans. A hypothesis returns no promotable evidence references. Neither result writes to memory. Existing controlled learning must separately authorise retention under the shared policy.

## Validation cases

Tests cover independent lineages, syndicated duplicates, stale and future-dated evidence, missing claim spans and hashes, source authentication, content integrity, claim relevance, contradictory evidence, evaluator failure, low confidence and resolver failure. CI run #171 passed all 154 BRAIN-OS learning/local-provider tests (154 passed, 0 failed), followed by successful live World Bank and CSO/World Bank regression demonstrations. The suite includes an end-to-end fixture proving the A1.4 validator can be injected directly into the A1.3 shared research capability.

## Limitations

This policy is a reusable contract and fail-closed decision layer, not a universal fact-checker. A1.4 does not itself implement publisher registries, a public-suffix database, cryptographic publisher identity, arbitrary page-span extraction, or domain-specific evaluators for medicine, law, science and finance. Those require independently reviewed adapters and domain policies. A1.5 will use this shared gate in a bounded multi-step research application with a claim ledger and reproducible traces.
