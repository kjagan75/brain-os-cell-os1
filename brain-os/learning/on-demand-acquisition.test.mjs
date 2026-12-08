import test from "node:test";
import assert from "node:assert/strict";
import { BrainOsOnDemandAcquisition } from "./on-demand-acquisition.mjs";

test("BRAIN-OS sufficient memory hit avoids the external model", async () => {
  let providerCalls = 0;
  let retentionCalls = 0;
  const runtime = new BrainOsOnDemandAcquisition({
    retrieveFromBrainOs: async () => ({
      sufficient: true, answer: "Stored answer", knowledgeRef: "knowledge:1", epistemicStatus: "validated"
    }),
    provider: { generate: async () => { providerCalls += 1; return { provider: "qwen", model: "test", text: "unused" }; } },
    retainInBrainOs: async () => { retentionCalls += 1; return { stored: true }; }
  });

  const result = await runtime.answer({ query: "known question" });
  assert.equal(result.source, "brain_os");
  assert.equal(result.answer, "Stored answer");
  assert.equal(result.providerCalls, 0);
  assert.equal(providerCalls, 0);
  assert.equal(retentionCalls, 0);
});

test("a memory miss calls Qwen and retains an unverified hypothesis", async () => {
  const retained = [];
  let providerCalls = 0;
  const runtime = new BrainOsOnDemandAcquisition({
    retrieveFromBrainOs: async () => ({ sufficient: false }),
    provider: { generate: async () => {
      providerCalls += 1;
      return { provider: "qwen", model: "qwen-test", requestId: "req-1", text: "Candidate answer" };
    } },
    retainInBrainOs: async record => { retained.push(record); return { stored: true, knowledgeRef: record.id }; },
    now: () => "2026-12-08T12:00:00.000Z",
    createId: (() => { let n = 0; return () => `id-${++n}`; })()
  });

  const result = await runtime.answer({ query: "new question" });
  assert.equal(providerCalls, 1);
  assert.equal(result.source, "external_model");
  assert.equal(result.answer, "Candidate answer");
  assert.equal(result.epistemicStatus, "hypothesis");
  assert.equal(retained.length, 1);
  assert.equal(retained[0].status, "hypothesis");
  assert.equal(retained[0].provenance.sourceRef, "qwen:qwen-test:req-1");
});

test("validated retention requires evidence references", async () => {
  const retained = [];
  const runtime = new BrainOsOnDemandAcquisition({
    retrieveFromBrainOs: async () => ({ sufficient: false }),
    provider: { generate: async () => ({ provider: "qwen", model: "test", text: "Candidate" }) },
    validateCandidate: async () => ({ status: "validated", confidence: 0.9, evidenceRefs: [] }),
    retainInBrainOs: async record => { retained.push(record); return { stored: true }; }
  });

  const result = await runtime.answer({ query: "question" });
  assert.equal(result.epistemicStatus, "hypothesis");
  assert.equal(retained[0].status, "hypothesis");
});

test("a provider failure returns no fabricated answer and retains nothing", async () => {
  let retentionCalls = 0;
  const runtime = new BrainOsOnDemandAcquisition({
    retrieveFromBrainOs: async () => ({ sufficient: false }),
    provider: { generate: async () => { throw new Error("offline"); } },
    retainInBrainOs: async () => { retentionCalls += 1; }
  });

  const result = await runtime.answer({ query: "unknown question" });
  assert.equal(result.status, "provider_unavailable");
  assert.equal(result.answer, null);
  assert.equal(retentionCalls, 0);
});
