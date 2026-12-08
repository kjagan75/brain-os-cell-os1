import test from "node:test";
import assert from "node:assert/strict";
import { createEvidenceValidationPolicy } from "./evidence-validation.mjs";

const candidate = { provider: "qwen", model: "qwen3:1.7b", text: "candidate answer" };

test("candidate remains a hypothesis when no independent evidence exists", async () => {
  const validate = createEvidenceValidationPolicy({
    resolveEvidence: async () => [],
    verifyEvidence: async () => ({ verified: true, supports: true }),
    evaluateCandidate: async () => ({ status: "pass", confidence: 0.99 })
  });
  const result = await validate({ query: "question", candidate });
  assert.equal(result.status, "hypothesis");
  assert.deepEqual(result.evidenceRefs, []);
  assert.ok(result.review.reasons.includes("no_independent_supporting_evidence"));
});

test("model cannot validate itself using its own provider or model citation", async () => {
  const validate = createEvidenceValidationPolicy({
    resolveEvidence: async () => [
      { sourceRef: "qwen:qwen3:1.7b:req-1", sourceType: "external_reference" },
      { sourceRef: "https://example.test/reference", sourceType: "external_reference" }
    ],
    verifyEvidence: async item => ({ verified: true, supports: true, confidence: 0.95 }),
    evaluateCandidate: async () => ({ status: "pass", confidence: 0.95 })
  });
  const result = await validate({ query: "question", candidate });
  assert.equal(result.status, "validated");
  assert.deepEqual(result.evidenceRefs, ["https://example.test/reference"]);
  assert.equal(result.review.rejectedEvidence[0].reason, "not_independent");
});

test("unverified evidence cannot promote a candidate", async () => {
  const validate = createEvidenceValidationPolicy({
    resolveEvidence: async () => [{ sourceRef: "ref:unverified", sourceType: "external_reference" }],
    verifyEvidence: async () => ({ verified: false, supports: true, confidence: 1 }),
    evaluateCandidate: async () => ({ status: "pass", confidence: 1 })
  });
  const result = await validate({ query: "question", candidate });
  assert.equal(result.status, "hypothesis");
  assert.deepEqual(result.evidenceRefs, []);
});

test("contradictory evidence is not accepted as support", async () => {
  const validate = createEvidenceValidationPolicy({
    resolveEvidence: async () => [{ sourceRef: "ref:contradiction", sourceType: "experiment" }],
    verifyEvidence: async () => ({ verified: true, supports: false, contradicts: true, confidence: 1 }),
    evaluateCandidate: async () => ({ status: "pass", confidence: 1 })
  });
  const result = await validate({ query: "question", candidate });
  assert.equal(result.status, "hypothesis");
  assert.equal(result.review.rejectedEvidence[0].reason, "contradictory");
});

test("independent supporting evidence plus a passing evaluator validates", async () => {
  const validate = createEvidenceValidationPolicy({
    resolveEvidence: async () => [
      { sourceRef: "reference:primary", sourceType: "external_reference" },
      { sourceRef: "experiment:replication", sourceType: "experiment" }
    ],
    verifyEvidence: async item => ({ verified: true, supports: true, confidence: item.sourceType === "experiment" ? 0.94 : 0.92 }),
    evaluateCandidate: async ({ evidence }) => ({ status: "pass", confidence: Math.min(...evidence.map(item => item.confidence)) })
  });
  const result = await validate({ query: "question", candidate });
  assert.equal(result.status, "validated");
  assert.equal(result.confidence, 0.92);
  assert.deepEqual(result.evidenceRefs, ["experiment:replication", "reference:primary"]);
});

test("a failed deterministic evaluator blocks promotion even with evidence", async () => {
  const validate = createEvidenceValidationPolicy({
    resolveEvidence: async () => [{ sourceRef: "reference:primary", sourceType: "external_reference" }],
    verifyEvidence: async () => ({ verified: true, supports: true, confidence: 0.99 }),
    evaluateCandidate: async () => ({ status: "fail", confidence: 0.99 })
  });
  const result = await validate({ query: "question", candidate });
  assert.equal(result.status, "hypothesis");
  assert.ok(result.review.reasons.includes("independent_evaluation_not_passed"));
});

test("a low confidence review remains a hypothesis", async () => {
  const validate = createEvidenceValidationPolicy({
    resolveEvidence: async () => [{ sourceRef: "reference:weak", sourceType: "external_reference" }],
    verifyEvidence: async () => ({ verified: true, supports: true, confidence: 0.65 }),
    evaluateCandidate: async () => ({ status: "pass", confidence: 0.65 })
  });
  const result = await validate({ query: "question", candidate });
  assert.equal(result.status, "hypothesis");
  assert.ok(result.review.reasons.includes("confidence_below_threshold"));
});

test("evidence policy integrates with acquisition and controls E004.1P promotion", async () => {
  const { BrainOsOnDemandAcquisition } = await import("./on-demand-acquisition.mjs");
  const retained = [];
  const validateCandidate = createEvidenceValidationPolicy({
    resolveEvidence: async () => [{ sourceRef: "reference:independent", sourceType: "external_reference" }],
    verifyEvidence: async () => ({ verified: true, supports: true, confidence: 0.96 }),
    evaluateCandidate: async () => ({ status: "pass", confidence: 0.94 })
  });
  const runtime = new BrainOsOnDemandAcquisition({
    retrieveFromBrainOs: async () => ({ sufficient: false }),
    provider: { generate: async () => candidate },
    validateCandidate,
    retainInBrainOs: async record => {
      retained.push(record);
      return { stored: true, knowledgeRef: record.id };
    }
  });
  const result = await runtime.answer({ query: "question needing evidence" });
  assert.equal(result.epistemicStatus, "validated");
  assert.equal(retained[0].status, "validated");
  assert.deepEqual(retained[0].evidenceRefs, ["reference:independent"]);
});

test("Qwen BRAIN-OS runtime accepts the common P4 evidence policy configuration", async () => {
  const { createQwenBrainOsRuntime } = await import("./qwen-brain-runtime.mjs");
  const rows = [];
  const store = {
    list: () => structuredClone(rows),
    listRelations: () => [],
    add: async input => {
      const row = { ...structuredClone(input), createdAt: new Date().toISOString() };
      rows.push(row);
      return structuredClone(row);
    },
    close: async () => {}
  };
  let providerCalls = 0;
  const runtime = createQwenBrainOsRuntime({
    openStore: async () => store,
    provider: { generate: async () => { providerCalls += 1; return candidate; } },
    evidenceValidation: {
      resolveEvidence: async () => [{ sourceRef: "reference:runtime", sourceType: "external_reference" }],
      verifyEvidence: async () => ({ verified: true, supports: true, confidence: 0.93 }),
      evaluateCandidate: async () => ({ status: "pass", confidence: 0.91 })
    }
  });
  const result = await runtime.answer({ query: "runtime evidence test" });
  assert.equal(result.epistemicStatus, "validated");
  assert.equal(result.validationReview.outcome, "evidence_validated");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].metadata.status, "validated");
  assert.equal(rows[0].metadata.validationReview.outcome, "evidence_validated");
  const second = await runtime.answer({ query: "runtime evidence test" });
  assert.equal(second.source, "brain_os");
  assert.equal(second.providerCalls, 0);
  assert.equal(second.validationReview.outcome, "evidence_validated");
  assert.equal(providerCalls, 1);
});

test("high evaluator score cannot inflate weak source evidence", async () => {
  const validate = createEvidenceValidationPolicy({
    resolveEvidence: async () => [{ sourceRef: "reference:weak", sourceType: "external_reference" }],
    verifyEvidence: async () => ({ verified: true, supports: true, confidence: 0.62 }),
    evaluateCandidate: async () => ({ status: "pass", confidence: 0.99 })
  });
  const result = await validate({ query: "question", candidate });
  assert.equal(result.status, "hypothesis");
  assert.equal(result.confidence, 0.62);
});
