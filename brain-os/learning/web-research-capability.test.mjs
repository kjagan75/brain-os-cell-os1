import test from "node:test";
import assert from "node:assert/strict";
import { createWebResearchCapability, createBraveWebSearchProvider, createSafeHttpPageFetcher, validateResearchUrl } from "./web-research-capability.mjs";
import { createBrainOsChatApplication } from "./chat-application.mjs";

const memoryStub = () => ({
  retrieved: [], retained: [],
  async retrieveFromBrainOs(input) { this.retrieved.push(input); return { sufficient: false, relevantContext: null }; },
  async retainInBrainOs(candidate) { this.retained.push(candidate); return { stored: true, knowledgeRef: candidate.id }; }
});

test("URL policy accepts public HTTPS and rejects unsafe schemes, local hosts, IP literals and non-allowlisted domains", () => {
  assert.equal(validateResearchUrl("https://www.cso.ie/census#section"), "https://www.cso.ie/census");
  assert.throws(() => validateResearchUrl("http://example.com"), /public HTTPS/);
  assert.throws(() => validateResearchUrl("https://localhost/admin"), /public HTTPS/);
  assert.throws(() => validateResearchUrl("https://127.0.0.1/admin"), /public HTTPS/);
  assert.throws(() => validateResearchUrl("https://example.com/private", { allowedDomains: ["cso.ie"] }), /allowlist/);
  assert.throws(() => validateResearchUrl("https://user:pass@example.com"), /public HTTPS/);
});

test("Brave adapter uses the fixed official endpoint and maps result metadata", async () => {
  let call;
  const provider = createBraveWebSearchProvider({
    apiKey: "test-secret",
    fetchImpl: async (url, options) => {
      call = { url: String(url), options };
      return {
        ok: true,
        json: async () => ({
          web: {
            results: [{
              title: "CSO Census",
              url: "https://www.cso.ie/census",
              description: "Official population data",
              page_age: "2022-06-23",
              profile: { long_name: "Central Statistics Office" }
            }]
          }
        })
      };
    }
  });
  const result = await provider.search({ query: "Ireland census population", limit: 3 });
  assert.equal(provider.providerId, "brave-web-search");
  assert.match(call.url, /^https:\/\/api\.search\.brave\.com\/res\/v1\/web\/search/);
  assert.equal(call.options.headers["x-subscription-token"], "test-secret");
  assert.equal(call.options.redirect, "error");
  assert.equal(result.results[0].publisher, "Central Statistics Office");
  assert.equal(result.results[0].snippet, "Official population data");
});

test("Brave adapter rejects malformed provider payloads and invalid query limits", async () => {
  const provider = createBraveWebSearchProvider({ apiKey: "x", fetchImpl: async () => ({ ok: true, json: async () => ({}) }) });
  await assert.rejects(() => provider.search({ query: "valid query" }), /web.results/);
  await assert.rejects(() => provider.search({ query: "valid query", limit: 11 }), /limit/);
});

test("safe page fetcher revalidates redirects and returns bounded content hashes", async () => {
  let calls = 0;
  const fetcher = createSafeHttpPageFetcher({
    fetchImpl: async url => {
      calls++;
      if (calls === 1) return { status: 302, headers: { get: key => key === "location" ? "https://www.cso.ie/final" : null } };
      return {
        status: 200, ok: true,
        headers: { get: key => key === "content-type" ? "text/plain; charset=utf-8" : key === "content-length" ? "11" : null },
        body: new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode("hello world")); controller.close(); } })
      };
    }
  });
  const page = await fetcher.fetch({ url: "https://www.cso.ie/start" });
  assert.equal(calls, 2);
  assert.equal(page.url, "https://www.cso.ie/final");
  assert.equal(page.content, "hello world");
  assert.equal(page.contentHash.length, 64);
});

test("safe page fetcher blocks unsafe redirect destinations and oversized bodies", async () => {
  const redirect = createSafeHttpPageFetcher({
    fetchImpl: async () => ({ status: 302, headers: { get: () => "http://127.0.0.1/admin" } })
  });
  await assert.rejects(() => redirect.fetch({ url: "https://example.com" }), /public HTTPS/);
  const oversized = createSafeHttpPageFetcher({
    maxBytes: 1024,
    fetchImpl: async () => ({
      status: 200, ok: true,
      headers: { get: key => key === "content-type" ? "text/plain" : null },
      body: new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(2048)); controller.close(); } })
    })
  });
  await assert.rejects(() => oversized.fetch({ url: "https://example.com" }), /byte limit/);
});

test("research returns deduplicated untrusted sources and bounded page content without promoting knowledge", async () => {
  const events = [];
  let pageCalls = 0;
  const handler = createWebResearchCapability({
    searchProvider: {
      providerId: "test-search",
      search: async ({ query, limit }) => {
        assert.equal(query, "Ireland population research");
        assert.equal(limit, 3);
        return { results: [
          { title: "CSO", url: "https://www.cso.ie/population", snippet: "Official source" },
          { title: "Duplicate", url: "https://www.cso.ie/population#top", snippet: "Duplicate" },
          { title: "Unsafe", url: "http://127.0.0.1", snippet: "Unsafe" },
          { title: "World Bank", url: "https://data.worldbank.org/indicator/SP.POP.TOTL?locations=IE", snippet: "Estimate" }
        ] };
      }
    },
    pageFetcher: { fetch: async ({ url }) => {
      pageCalls++;
      return { url, content: "Untrusted page content", contentType: "text/plain", retrievedAt: "2026-12-08T00:00:00.000Z" };
    } },
    maxResults: 3, maxPages: 2,
    now: () => "2026-12-08T00:00:00.000Z"
  });
  const result = await handler({
    request: { policy: { allowExternalAcquisition: true } },
    query: "Ireland population research",
    recordEvent: (...event) => events.push(event)
  });
  assert.equal(result.status, "completed");
  assert.equal(result.epistemicStatus, "hypothesis");
  assert.equal(result.output.sources.length, 2);
  assert.equal(result.output.rejectedResults, 1);
  assert.equal(result.output.sources[0].trust, "untrusted");
  assert.equal(result.output.sources[0].verificationStatus, "unverified");
  assert.equal(result.output.sources[0].page.content, "Untrusted page content");
  assert.equal(result.output.canPromote, false);
  assert.deepEqual(result.evidenceRefs, []);
  assert.equal(pageCalls, 2);
  assert.ok(events.some(event => event[0] === "web-search"));
  assert.ok(events.some(event => event[0] === "web-page-fetch"));
});

test("research respects external acquisition policy and does not call search", async () => {
  let calls = 0;
  const handler = createWebResearchCapability({ searchProvider: { search: async () => { calls++; return []; } } });
  const result = await handler({
    request: { policy: { allowExternalAcquisition: false } },
    query: "Research this",
    recordEvent() {}
  });
  assert.equal(calls, 0);
  assert.equal(result.status, "uncertain");
  assert.equal(result.output, null);
  assert.deepEqual(result.evidenceRefs, []);
});

test("research search failure is surfaced to the shared orchestrator instead of fabricated as success", async () => {
  const handler = createWebResearchCapability({ searchProvider: { search: async () => { throw new Error("search offline"); } } });
  await assert.rejects(() => handler({
    request: { policy: { allowExternalAcquisition: true } }, query: "Research this"
  }), /search offline/);
});

test("chat research task uses the shared orchestrator, scoped memory and explicit web trace; Qwen is not called", async () => {
  const memory = memoryStub();
  let qwenCalls = 0;
  const webResearch = createWebResearchCapability({
    searchProvider: {
      providerId: "test-search",
      search: async () => ({ results: [{ title: "Official data", url: "https://www.cso.ie/data", snippet: "Population dataset" }] })
    }
  });
  const app = createBrainOsChatApplication({
    memory,
    provider: { providerId: "qwen-local", generate: async () => { qwenCalls++; return { provider: "qwen-local", model: "test", text: "should not run" }; } },
    nativeCapabilities: { "research-web": webResearch },
    applicationId: "research",
    principalId: "research-user",
    partitionId: "research-private"
  });
  const run = await app.research("Find official Ireland population data");
  assert.equal(run.request.task.type, "research-web");
  assert.equal(run.request.policy.allowExternalAcquisition, true);
  assert.equal(run.request.policy.allowKnowledgeRetention, false);
  assert.equal(run.request.providerPolicy.mode, "disabled");
  assert.equal(run.result.source, "native");
  assert.equal(run.result.epistemicStatus, "hypothesis");
  assert.equal(run.result.output.researchStatus, "candidate_sources_only");
  assert.equal(run.result.output.sources[0].trust, "untrusted");
  assert.deepEqual(run.result.evidenceRefs, []);
  assert.equal(qwenCalls, 0);
  assert.equal(memory.retrieved.length, 1);
  assert.equal(memory.retrieved[0].scope.applicationId, "research");
  assert.equal(memory.retained.length, 0);
  assert.ok(run.trace.events.some(event => event.stage === "web-search"));
  assert.ok(run.trace.events.some(event => event.stage === "web-research"));
});

test("chat research can explicitly disable web acquisition", async () => {
  let calls = 0;
  const app = createBrainOsChatApplication({
    memory: memoryStub(),
    nativeCapabilities: { "research-web": createWebResearchCapability({ searchProvider: { search: async () => { calls++; return { results: [] }; } } }) }
  });
  const run = await app.research("Do not search", { allowExternalAcquisition: false });
  assert.equal(calls, 0);
  assert.equal(run.result.status, "uncertain");
  assert.equal(run.result.epistemicStatus, "hypothesis");
});

test("explicit research bypasses a cached answer and searches for fresh external sources", async () => {
  const memory = {
    calls: 0,
    async retrieveFromBrainOs() {
      this.calls++;
      return { sufficient: true, answer: "Old cached population", epistemicStatus: "validated", evidenceRefs: ["old-source"] };
    },
    async retainInBrainOs() { throw new Error("research candidates must not be retained"); }
  };
  let searches = 0;
  const app = createBrainOsChatApplication({
    memory,
    nativeCapabilities: {
      "research-web": createWebResearchCapability({
        searchProvider: { search: async () => { searches++; return { results: [{ title: "Current source", url: "https://www.cso.ie/current" }] }; } }
      })
    }
  });
  const result = await app.research("Current population statistics Ireland");
  assert.equal(memory.calls, 1);
  assert.equal(searches, 1);
  assert.equal(result.result.source, "native");
  assert.notEqual(result.result.output.answer, "Old cached population");
  assert.equal(result.result.output.sources.length, 1);
});

test("research claim can pass the shared independent evidence gate without auto-promoting memory", async () => {
  const memory = memoryStub();
  let validatorInput;
  const webResearch = createWebResearchCapability({
    searchProvider: {
      providerId: "test-search",
      search: async () => ({ results: [{ title: "Official source", url: "https://www.cso.ie/population", snippet: "Population" }] })
    },
    validateCandidate: async input => {
      validatorInput = input;
      return {
        status: "validated",
        confidence: 0.94,
        evidenceRefs: ["https://www.cso.ie/independent-table"],
        review: { verifiedEvidenceCount: 2, requiredIndependentSources: 2, reasons: [] }
      };
    }
  });
  const app = createBrainOsChatApplication({
    memory,
    nativeCapabilities: { "research-web": webResearch },
    applicationId: "research",
    principalId: "claim-user",
    partitionId: "claim-private"
  });
  const run = await app.research("Check Ireland's 2022 census population", {
    candidateClaim: "The CSO census population was 5,149,139."
  });
  assert.equal(validatorInput.query, "Check Ireland's 2022 census population");
  assert.equal(validatorInput.candidate.provider, "web-research-claim");
  assert.equal(validatorInput.candidate.text, "The CSO census population was 5,149,139.");
  assert.equal(run.result.epistemicStatus, "validated");
  assert.deepEqual(run.result.evidenceRefs, ["https://www.cso.ie/independent-table"]);
  assert.equal(run.result.output.claimValidation.status, "validated");
  assert.equal(run.result.output.canPromote, false);
  assert.equal(memory.retained.length, 0);
  assert.ok(run.trace.events.some(event => event.stage === "claim-validation"));
});

test("a proposed claim remains a hypothesis when no independent validator is configured", async () => {
  const app = createBrainOsChatApplication({
    memory: memoryStub(),
    nativeCapabilities: {
      "research-web": createWebResearchCapability({
        searchProvider: { search: async () => ({ results: [{ title: "Candidate", url: "https://example.com/data" }] }) }
      })
    }
  });
  const run = await app.research("Check this claim", { candidateClaim: "A proposed factual claim." });
  assert.equal(run.result.epistemicStatus, "hypothesis");
  assert.deepEqual(run.result.evidenceRefs, []);
  assert.equal(run.result.output.claimValidation.review.outcome, "no_independent_validator");
});
