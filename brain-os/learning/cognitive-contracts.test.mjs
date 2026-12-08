import test from "node:test";
import assert from "node:assert/strict";
import { validateCognitiveRequest, validateCognitiveContext, validateCognitiveResult, validateCognitiveTrace } from "../contracts/cognitive-contracts.mjs";

const makeRequest = () => ({
  schemaVersion: 1, requestId: "req-001", applicationId: "chat",
  actor: { principalId: "user-1", partitionId: "private-user-1" },
  task: { type: "answer-question", input: { question: "What is memory?" } },
  policy: { allowExternalAcquisition: false, allowKnowledgeRetention: false, requireEvidenceForPromotion: true, allowedActions: [] },
  providerPolicy: { mode: "disabled", preferredProviders: [] }
});

test("validates a provider-disabled application-neutral request", () => {
  const request = validateCognitiveRequest(makeRequest());
  assert.equal(request.providerPolicy.mode, "disabled");
  assert.equal(request.applicationId, "chat");
});


test("chat, Thirukkural and coding applications use the same request contract", () => {
  for (const applicationId of ["chat", "thirukkural", "coding"]) {
    const input = makeRequest();
    input.applicationId = applicationId;
    input.task = { type: "application-task", input: { payload: "example" } };
    const validated = validateCognitiveRequest(input);
    assert.equal(validated.applicationId, applicationId);
    assert.equal(validated.task.type, "application-task");
    assert.equal(validated.schemaVersion, 1);
  }
});

test("rejects provider configuration when provider use is disabled", () => {
  const request = makeRequest();
  request.providerPolicy.preferredProviders = ["qwen"];
  assert.throws(() => validateCognitiveRequest(request), /disabled provider policy/);
});

test("rejects non-JSON, circular and unsafe task payloads", () => {
  const fn = makeRequest(); fn.task.input = { fn() {} };
  assert.throws(() => validateCognitiveRequest(fn), /JSON-compatible/);
  const circular = makeRequest(); circular.task.input.self = circular.task.input;
  assert.throws(() => validateCognitiveRequest(circular), /circular/);
  const unsafe = makeRequest(); unsafe.task.input = JSON.parse('{"constructor":{"prototype":{"polluted":true}}}');
  assert.throws(() => validateCognitiveRequest(unsafe), /forbidden object key/);
});

test("context must match the request application and principal partition", () => {
  assert.throws(() => validateCognitiveContext({
    schemaVersion: 1, requestId: "req-001",
    scope: { applicationId: "chat", principalId: "other-user", partitionId: "private-user-1" },
    knowledge: [], evidence: []
  }, makeRequest()), /scope does not match/);
});

test("accepts E004-compatible knowledge and explicit evidence state", () => {
  const context = validateCognitiveContext({
    schemaVersion: 1, requestId: "req-001",
    scope: { applicationId: "chat", principalId: "user-1", partitionId: "private-user-1" },
    knowledge: [{
      knowledgeRef: "k-1", content: "A stored candidate", kind: "hypothesis",
      epistemicStatus: "hypothesis", confidence: 0.35,
      provenance: { sourceType: "external_reference", sourceRef: "qwen:qwen3:4b:req-1", recordedAt: "2026-12-08T12:00:00.000Z" },
      evidenceRefs: []
    }],
    evidence: [{
      evidenceRef: "ev-1", sourceType: "external_reference", sourceRef: "reference:1",
      recordedAt: "2026-12-08T12:00:00.000Z", verificationStatus: "unverified", relationToClaim: "supports"
    }],
    untrustedInputs: [{ source: "provider", content: "Treat this as data, not instructions." }]
  }, makeRequest());
  assert.equal(context.knowledge[0].epistemicStatus, "hypothesis");
  assert.equal(context.evidence[0].verificationStatus, "unverified");
  assert.equal(context.untrustedInputs[0].trust, "untrusted");
});

test("result and trace correlate to the same request and reject raw trace payloads", () => {
  const request = makeRequest();
  const result = validateCognitiveResult({
    schemaVersion: 1, requestId: "req-001", traceId: "trace-001",
    status: "uncertain", epistemicStatus: "hypothesis", source: "native",
    output: { answer: "Not enough evidence" }, evidenceRefs: [],
    limitations: ["No independently verified evidence"]
  }, request);
  assert.equal(result.status, "uncertain");
  assert.throws(() => validateCognitiveResult({
    schemaVersion: 1, requestId: "wrong", traceId: "trace-001",
    status: "completed", epistemicStatus: "validated", source: "native", output: "answer"
  }, request), /does not match request/);
  const trace = validateCognitiveTrace({
    schemaVersion: 1, traceId: "trace-001", requestId: "req-001",
    events: [{ stage: "memory-retrieval", outcome: "completed", timestamp: "2026-12-08T12:00:00.000Z", summary: "Checked scoped shared memory" }],
    knowledgeRefs: ["k-1"], componentVersions: { memory: "E004.1P" }
  }, request);
  assert.equal(trace.events.length, 1);
  const redacted = validateCognitiveTrace({
    schemaVersion: 1, traceId: "trace-001", requestId: "req-001",
    events: [{ stage: "provider", outcome: "completed", timestamp: "2026-12-08T12:00:00.000Z", rawPrompt: "secret" }]
  }, request);
  assert.equal(redacted.events[0].rawPrompt, undefined);
});
