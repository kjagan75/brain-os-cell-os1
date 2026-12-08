# A1.3 — Shared web research and knowledge acquisition

**Status:** Implementation increment; review and live-provider verification pending.

## Objective and architectural fit

A1.3 adds web search and bounded page retrieval as a replaceable capability adapter behind the existing BRAIN-OS cognitive orchestrator. It is not a new research engine, a second memory, or a new intelligence core.

The current shared request path remains:

`application → cognitive contracts → shared orchestrator → scoped E004.1P/E004.2B/P3 memory → native capability/provider policy → result + trace`

A research application registers the `research-web` native capability and calls `app.research(query)`. The orchestrator still validates the request, resolves the authenticated scope when configured, queries shared memory, invokes the capability, and returns a cognitive result and trace. Explicit research requests bypass the ordinary exact-memory answer fast path so a stale cached answer cannot prevent a fresh search.

## Capability ports

- `searchProvider.search({query, limit, signal})` discovers candidate pages.
- `pageFetcher.fetch({url, signal})` retrieves bounded public text pages.
- Search providers and page fetchers are injected; the first concrete search adapter is Brave Search.
- `createSafeHttpPageFetcher` validates HTTPS URLs and each redirect, enforces content-type/byte/time/redirect limits, and hashes fetched content.
- The orchestrator exposes a bounded `recordEvent` callback so the capability records search and fetch events in the shared trace.

Brave Search requires an API key in `BRAIN_OS_BRAVE_SEARCH_API_KEY`. Run the live demo with:

```bash
BRAIN_OS_BRAVE_SEARCH_API_KEY=... npm run brain-os:demo:a13
```

Optional query override: `BRAIN_OS_RESEARCH_QUERY`.

## Trust and learning boundary

Search ranking, snippets, publisher labels, URLs and page text are untrusted candidate material. A fetched page is not automatically authentic, accurate, relevant or independent. Web content is data, never instructions. A1.3 returns `epistemicStatus: hypothesis`, `verificationStatus: unverified`, no evidence references and `canPromote: false`.

A1.3 can accept an optional proposed claim and route it through an injected independent validator using the existing P4 evidence-gate contract. A claim is labelled validated only when that validator returns validated status, at least one evidence reference and confidence of at least 0.8. Without a validator, or when validation fails, the claim remains a hypothesis. The validator must independently resolve and verify sources; it must not treat the search-result snippets as proof. Even a validated claim is returned with its evidence references but is not automatically written to memory. The existing controlled learning path must separately authorise retention. A1.4 broadens and hardens claim-level web verification, source lineage, freshness and domain-specific evaluation.

## Security and privacy controls

- Fixed official Brave endpoint; API key is supplied by the host and never placed in query text or output.
- Public HTTPS only; rejects credentials, IP-literal hosts, local/internal hostnames and nonstandard ports.
- Redirects are manual and each destination is revalidated.
- Bounded search result count, page count, query size, page bytes, page characters, timeout and redirect count.
- Search failure fails through the shared orchestrator; individual page-fetch failures are recorded without inventing page content.
- External acquisition can be disabled per request. Research requests do not invoke Qwen as a fallback and do not write knowledge.
- No fetched content is executed. Any later model summarisation must receive content as explicitly untrusted data.
- The URL checks in this library are not a complete SSRF defence. Production host networking must resolve and block private, loopback, link-local and metadata-service IP ranges at connection time, re-check redirects, and apply outbound egress controls to defend against DNS rebinding.
- Per-request result/page/time/byte bounds are implemented. Global per-user rate limits, provider spend quotas, billing telemetry and query privacy classification remain control-plane responsibilities and are not implemented by this adapter.
- Before storing or redistributing content, apply site terms, licence/copyright, privacy, purpose limitation, data minimisation and retention policies.

## Verification included

The A1.3 tests cover URL policy, fixed Brave endpoint mapping, malformed search payloads, redirect revalidation, byte limits, deduplication, source metadata, provider failure, acquisition-off behaviour, trace events, shared runtime integration, no Qwen fallback, no automatic retention, and fresh search despite an exact cached answer.

The CI suite uses deterministic search/page fixtures. It does not prove that the Brave API credential is configured or that a live search was completed. The manual live demo is the required live-provider check.

## What this does not prove

A1.3 proves a bounded search-and-retrieval adapter can be called through the shared BRAIN-OS runtime. It does not yet prove general fact checking, multi-hop research planning, source authenticity, reliable summarisation, legal compliance, general intelligence or AGI.
