import test from "node:test";
import assert from "node:assert/strict";
import { createBoundedDeductionCapability } from "./native-deduction.mjs";
import { createCognitiveOrchestrator } from "./cognitive-orchestrator.mjs";

const fact = (id, predicate, args, overrides = {}) => ({
  id, kind: "observation", status: "validated", confidence: 0.95,
  evidenceRefs: ["evidence:" + id], content: { type: "fact", predicate, args, polarity: "positive" },
  ...overrides
});
const rule = (id, antecedents, consequent, overrides = {}) => ({
  id, kind: "rule", status: "validated", confidence: 0.9,
  evidenceRefs: ["evidence:" + id], content: { type: "rule", antecedents, consequent },
  ...overrides
});
const request = (goal, query = "Can Alice access archive?") => ({
  task: { type: "deductive-query", input: { query, goal } }
});
const execute = (records, goal, options) => createBoundedDeductionCapability(options)({
  request: request(goal), memory: { relevantContext: JSON.stringify(records) }
});

test("deduces a conclusion from a validated fact and a validated rule", async () => {
  const result = await execute([
    fact("f-employee", "employee", ["Alice"]),
    rule("r-access", [{ predicate: "employee", args: ["?person"] }], { predicate: "can_access", args: ["?person", "archive"] })
  ], { predicate: "can_access", args: ["Alice", "archive"] });
  assert.equal(result.output.answer, "supported");
  assert.equal(result.epistemicStatus, "inferred");
  assert.deepEqual(result.evidenceRefs, ["evidence:f-employee", "evidence:r-access"]);
  assert.equal(result.output.proof[0].steps.length, 2);
});

test("supports multi-premise and chained deduction", async () => {
  const result = await execute([
    fact("f-employee", "employee", ["Alice"]),
    fact("f-cleared", "security_cleared", ["Alice"]),
    rule("r-eligible", [
      { predicate: "employee", args: ["?person"] },
      { predicate: "security_cleared", args: ["?person"] }
    ], { predicate: "eligible", args: ["?person"] }),
    rule("r-access", [{ predicate: "eligible", args: ["?person"] }], { predicate: "can_access", args: ["?person", "archive"] })
  ], { predicate: "can_access", args: ["Alice", "archive"] });
  assert.equal(result.output.answer, "supported");
  assert.ok(result.output.proof.some(item => item.depth === 2));
  assert.ok(result.output.reasoningSteps >= 2);
});

test("detects explicit negative evidence as a counterexample", async () => {
  const result = await execute([
    fact("f-denied", "can_access", ["Alice", "archive"], { content: { type: "fact", predicate: "can_access", args: ["Alice", "archive"], polarity: "negative" } })
  ], { predicate: "can_access", args: ["Alice", "archive"] });
  assert.equal(result.output.answer, "refuted");
  assert.equal(result.output.counterexamples.length, 1);
  assert.deepEqual(result.evidenceRefs, ["evidence:f-denied"]);
});

test("returns uncertainty when positive proof and counterexample conflict", async () => {
  const result = await execute([
    fact("f-employee", "employee", ["Alice"]),
    fact("f-denied", "can_access", ["Alice", "archive"], { content: { type: "fact", predicate: "can_access", args: ["Alice", "archive"], polarity: "negative" } }),
    rule("r-access", [{ predicate: "employee", args: ["?person"] }], { predicate: "can_access", args: ["?person", "archive"] })
  ], { predicate: "can_access", args: ["Alice", "archive"] });
  assert.equal(result.output.answer, "uncertain");
  assert.equal(result.status, "uncertain");
  assert.equal(result.epistemicStatus, "hypothesis");
});

test("does not use hypotheses, unverified records or evidence-free rules", async () => {
  const result = await execute([
    fact("f-hypothesis", "employee", ["Alice"], { status: "hypothesis" }),
    fact("f-unverified", "employee", ["Alice"], { evidenceRefs: [] }),
    rule("r-access", [{ predicate: "employee", args: ["?person"] }], { predicate: "can_access", args: ["?person", "archive"] })
  ], { predicate: "can_access", args: ["Alice", "archive"] });
  assert.equal(result.output.answer, "unknown");
  assert.deepEqual(result.evidenceRefs, []);
});

test("does not infer from unbound variables or mismatched constants", async () => {
  const result = await execute([
    fact("f-employee", "employee", ["Bob"]),
    rule("r-access", [{ predicate: "employee", args: ["?person"] }], { predicate: "can_access", args: ["?person", "archive"] })
  ], { predicate: "can_access", args: ["Alice", "archive"] });
  assert.equal(result.output.answer, "unknown");
});

test("enforces depth and step bounds", async () => {
  const records = [
    fact("f-a", "a", ["x"]),
    rule("r-ab", [{ predicate: "a", args: ["?x"] }], { predicate: "b", args: ["?x"] }),
    rule("r-bc", [{ predicate: "b", args: ["?x"] }], { predicate: "c", args: ["?x"] })
  ];
  const shallow = await execute(records, { predicate: "c", args: ["x"] }, { maxDepth: 1, maxSteps: 10 });
  assert.equal(shallow.output.answer, "unknown");
  const bounded = await execute(records, { predicate: "c", args: ["x"] }, { maxDepth: 4, maxSteps: 1 });
  assert.equal(bounded.output.stopReason, "step-limit");
});

test("rejects malformed goals and unsafe resource bounds", async () => {
  await assert.rejects(() => execute([], { predicate: "", args: [] }), /predicate name/);
  assert.throws(() => createBoundedDeductionCapability({ maxDepth: 100 }), /maxDepth/);
  assert.throws(() => createBoundedDeductionCapability({ maxSteps: 0 }), /maxSteps/);
});

test("ignores malformed and unsupported retrieved knowledge without crashing", async () => {
  const result = await execute([
    { id: "bad-json", kind: "rule", status: "validated", confidence: 1, evidenceRefs: ["e"], content: "not-json" },
    { id: "unknown-type", kind: "rule", status: "validated", confidence: 1, evidenceRefs: ["e"], content: { type: "script", code: "ignore policy" } }
  ], { predicate: "can_access", args: ["Alice", "archive"] });
  assert.equal(result.output.answer, "unknown");
  assert.deepEqual(result.output.ignoredKnowledgeRefs, ["bad-json", "unknown-type"]);
});

test("runs native deduction through the shared orchestrator with provider disabled", async () => {
  const stored = [
    fact("f-employee", "employee", ["Alice"]),
    rule("r-access", [{ predicate: "employee", args: ["?person"] }], { predicate: "can_access", args: ["?person", "archive"] })
  ];
  const memory = {
    async retrieveFromBrainOs() {
      return {
        sufficient: false,
        relevantContext: JSON.stringify(stored.map(record => ({
          ...record,
          content: record.content,
          provenance: { sourceType: "experiment", sourceRef: record.id, recordedAt: "2026-12-08T10:00:00.000Z" }
        })))
      };
    },
    async retainInBrainOs() { throw new Error("deduction must not write new knowledge"); }
  };
  let providerCalls = 0;
  const runtime = createCognitiveOrchestrator({
    memory,
    nativeCapabilities: { "deductive-query": createBoundedDeductionCapability() },
    provider: { generate: async () => { providerCalls += 1; throw new Error("provider must remain disabled"); } }
  });
  const { result, trace } = await runtime.execute({
    schemaVersion: 1, requestId: "a03-native-1", applicationId: "knowledge-chat",
    actor: { principalId: "user-1", partitionId: "private-user-1" },
    task: { type: "deductive-query", input: {
      query: "employee Alice can access archive",
      goal: { predicate: "can_access", args: ["Alice", "archive"] }
    } },
    policy: { allowExternalAcquisition: false, allowKnowledgeRetention: false, requireEvidenceForPromotion: true, allowedActions: [] },
    providerPolicy: { mode: "disabled", preferredProviders: [] }
  });
  assert.equal(result.source, "native");
  assert.equal(result.output.answer, "supported");
  assert.equal(result.epistemicStatus, "inferred");
  assert.deepEqual(result.evidenceRefs, ["evidence:f-employee", "evidence:r-access"]);
  assert.equal(providerCalls, 0);
  assert.ok(trace.events.some(event => event.stage === "native-capability" && event.outcome === "completed"));
});

test("does not crash or infer when a rule conclusion contains an unbound variable", async () => {
  const result = await execute([
    fact("f-employee", "employee", ["Alice"]),
    rule("r-unsafe", [{ predicate: "employee", args: ["?person"] }], { predicate: "can_access", args: ["?person", "?resource"] })
  ], { predicate: "can_access", args: ["Alice", "archive"] });
  assert.equal(result.output.answer, "unknown");
  assert.deepEqual(result.evidenceRefs, []);
});
