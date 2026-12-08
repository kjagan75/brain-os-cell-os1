import test from "node:test";
import assert from "node:assert/strict";
import { createWebClaimValidationPolicy } from "./web-claim-validation.mjs";
import { createWebResearchCapability } from "./web-research-capability.mjs";

const NOW = "2026-12-08T12:00:00.000Z";
const claim = { text: "Ireland's population was 5.3 million in 2025." };
const source = (id, overrides = {}) => ({
  sourceRef: "https://publisher" + id + ".example/report",
  canonicalUrl: "https://publisher" + id + ".example/report",
  publisher: "Publisher " + id,
  publisherId: "publisher-" + id,
  lineageId: "lineage-" + id,
  independenceKey: "independent-" + id,
  contentHash: "a".repeat(64),
  publishedAt: "2026-11-01T00:00:00.000Z",
  retrievedAt: NOW,
  claimSpan: { start: 0, end: 14, text: "population was" },
  ...overrides
});
const validVerdict = async () => ({
  authenticated: true, integrityVerified: true, claimRelevant: true,
  verified: true, supports: true, contradicts: false, confidence: 0.94
});
const policy = (items, options = {}) => createWebClaimValidationPolicy({
  resolveEvidence: async () => items,
  verifyEvidence: validVerdict,
  evaluateClaim: async () => ({ status: "pass", confidence: 0.93 }),
  now: () => NOW,
  ...options
});

test("validates a claim only with two independently verified current source lineages and exact claim spans", async () => {
  const result = await policy([source("a"), source("b")])({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "validated");
  assert.equal(result.confidence, 0.93);
  assert.equal(result.evidenceRefs.length, 2);
  assert.equal(result.claimEvidence[0].claimSpan.text, "population was");
  assert.equal(result.review.independentSourceLineages, 2);
});

test("does not count syndicated copies or multiple URLs from one source lineage independently", async () => {
  const result = await policy([
    source("a"),
    source("b", { lineageId: "lineage-a", independenceKey: "independent-a" })
  ])({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "hypothesis");
  assert.equal(result.review.independentSourceLineages, 1);
  assert.ok(result.review.rejectedEvidence.some(item => item.reason === "not_independent_source_lineage"));
});

test("stale publication evidence fails closed", async () => {
  const result = await policy([
    source("a", { publishedAt: "2024-01-01T00:00:00.000Z" }),
    source("b")
  ])({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "hypothesis");
  assert.ok(result.review.rejectedEvidence.some(item => item.reason === "stale_evidence"));
});

test("credible contradiction blocks promotion even when two other sources support the claim", async () => {
  const result = await policy([source("a"), source("b"), source("c")], {
    verifyEvidence: async item => item.publisherId === "publisher-c"
      ? { authenticated: true, integrityVerified: true, claimRelevant: true, verified: true, supports: false, contradicts: true, confidence: 0.96 }
      : validVerdict()
  })({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "hypothesis");
  assert.ok(result.review.reasons.includes("credible_contradictory_evidence"));
  assert.equal(result.evidenceRefs.length, 0);
});

test("unauthenticated or integrity-failed evidence cannot support a claim", async () => {
  const result = await policy([source("a"), source("b")], {
    verifyEvidence: async () => ({ authenticated: false, integrityVerified: false, claimRelevant: true, verified: true, supports: true, confidence: 1 })
  })({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "hypothesis");
  assert.equal(result.review.verifiedSupportingSources, 0);
});

test("missing claim spans, hashes, publisher lineage or publication times are rejected", async () => {
  const result = await policy([
    source("a", { claimSpan: null }),
    source("b", { contentHash: "bad" }),
    source("c", { publisherId: "" }),
    source("d", { publishedAt: null })
  ])({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "hypothesis");
  assert.equal(result.review.rejectedEvidence.length, 4);
});

test("future-dated evidence is rejected", async () => {
  const result = await policy([
    source("a", { publishedAt: "2027-01-01T00:00:00.000Z" }),
    source("b")
  ])({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "hypothesis");
  assert.ok(result.review.rejectedEvidence.some(item => item.reason === "future_dated_evidence"));
});

test("domain evaluator failure and weak confidence prevent validation", async () => {
  const result = await policy([source("a"), source("b")], {
    evaluateClaim: async () => ({ status: "fail", confidence: 0.99 })
  })({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "hypothesis");
  assert.ok(result.review.reasons.includes("domain_evaluation_not_passed"));
});

test("resolver failure remains a hypothesis and is reported", async () => {
  const validate = createWebClaimValidationPolicy({
    resolveEvidence: async () => { throw new Error("offline"); },
    verifyEvidence: validVerdict,
    evaluateClaim: async () => ({ status: "pass", confidence: 1 }),
    now: () => NOW
  });
  const result = await validate({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "hypothesis");
  assert.equal(result.review.resolverError, "offline");
});

test("invalid policy bounds are rejected", () => {
  assert.throws(() => createWebClaimValidationPolicy({
    resolveEvidence: async () => [], verifyEvidence: validVerdict, minIndependentSources: 1
  }), /minIndependentSources/);
});

test("low confidence evidence cannot pass the shared P4 gate", async () => {
  const result = await policy([source("a"), source("b")], {
    verifyEvidence: async () => ({
      authenticated: true, integrityVerified: true, claimRelevant: true,
      verified: true, supports: true, contradicts: false, confidence: 0.72
    }),
    evaluateClaim: async () => ({ status: "pass", confidence: 0.99 })
  })({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "hypothesis");
  assert.equal(result.confidence, 0.72);
  assert.ok(result.review.reasons.includes("confidence_below_threshold"));
});

test("evidence that does not address the exact claim span is rejected", async () => {
  const result = await policy([source("a"), source("b")], {
    verifyEvidence: async () => ({
      authenticated: true, integrityVerified: true, claimRelevant: false,
      verified: true, supports: true, contradicts: false, confidence: 0.99
    })
  })({ query: "Ireland population 2025", claim });
  assert.equal(result.status, "hypothesis");
  assert.equal(result.review.verifiedSupportingSources, 0);
});

test("A1.4 validator plugs directly into A1.3 shared web research capability", async () => {
  const validateCandidate = createWebClaimValidationPolicy({
    resolveEvidence: async () => [source("a"), source("b")],
    verifyEvidence: validVerdict,
    evaluateClaim: async () => ({ status: "pass", confidence: 0.93 }),
    now: () => NOW
  });
  const handler = createWebResearchCapability({
    searchProvider: {
      providerId: "fixture-search",
      search: async () => ({ results: [
        { title: "Publisher A", url: "https://publishera.example/report" },
        { title: "Publisher B", url: "https://publisherb.example/report" }
      ] })
    },
    validateCandidate,
    now: () => NOW
  });
  const result = await handler({
    request: {
      requestId: "research-request-1",
      task: { input: { candidateClaim: claim.text } },
      policy: { allowExternalAcquisition: true }
    },
    query: "Ireland population 2025",
    recordEvent() {}
  });
  assert.equal(result.epistemicStatus, "validated");
  assert.equal(result.output.claimValidation.status, "validated");
  assert.equal(result.output.canPromote, false);
  assert.equal(result.output.claimValidation.evidenceRefs.length, 2);
});
