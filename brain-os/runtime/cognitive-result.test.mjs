import test from "node:test";
import assert from "node:assert/strict";
import { runCognitiveEngine } from "./cognitive-engine.mjs";
import { evaluateCognitiveResult } from "./cognitive-result.mjs";

const now = "2026-12-10T12:00:00.000Z";
const criterion = "Explain evaporation";
const sourceRecord = {
  id: "evaporation-source",
  content: "Evaporation changes liquid water into water vapour.",
  kind: "observation",
  status: "validated",
  confidence: 0.99,
  tags: ["water-cycle", "evaporation"],
  provenance: { sourceType: "experiment", sourceRef: "fixture:water-cycle", recordedAt: now },
  evidenceRefs: ["fixture://science/water-cycle#evaporation"]
};
async function makeCognitiveResult() {
  const capabilities = [{
    actionId: "science.explain-evaporation",
    risk: "low",
    satisfiesCriteria: [criterion],
    requiresValidatedKnowledge: ["evaporation-source"],
    buildInput: ({ task }) => ({ goal: task.goal })
  }];
  return runCognitiveEngine({
    taskId: "science-evaporation-001",
    goal: "Explain evaporation from validated evidence",
    constraints: ["Use retrieved evidence only"],
    successCriteria: [criterion],
    createdAt: now,
    retrieveKnowledge: async () => [sourceRecord],
    capabilities,
    registry: new Map(capabilities.map(item => [item.actionId, { actionId: item.actionId, risk: item.risk }]))
  });
}
const assessSatisfied = async () => ({
  status: "satisfied",
  evidenceRecordIds: ["evaporation-source"]
});

test("separates evidence readiness from execution and verified completion", async () => {
  const cognitiveResult = await makeCognitiveResult();
  const result = await evaluateCognitiveResult({
    cognitiveResult,
    retrieveKnowledge: async () => [sourceRecord],
    assessCriterion: assessSatisfied
  });
  assert.equal(result.contract, "brain-os.cognitive-result.v1");
  assert.equal(result.readiness, "ready_for_execution");
  assert.equal(result.plan.status, "ready");
  assert.equal(result.evidence.status, "sufficient");
  assert.equal(result.execution.status, "not_started");
  assert.equal(result.execution.attempted, false);
  assert.equal(result.taskCompletion.status, "not_verified");
  assert.equal(result.taskCompletion.verified, false);
  assert.equal(result.governance.completionClaimed, false);
});

test("holds the plan and proposes evidence collection when evidence is unknown", async () => {
  const cognitiveResult = await makeCognitiveResult();
  const result = await evaluateCognitiveResult({
    cognitiveResult,
    retrieveKnowledge: async () => [],
    assessCriterion: async () => ({ status: "satisfied", evidenceRecordIds: [] })
  });
  assert.equal(result.readiness, "needs_evidence");
  assert.equal(result.plan.status, "held");
  assert.equal(result.evidence.assessments[0].status, "unknown");
  assert.equal(result.recovery.required, true);
  assert.equal(result.recovery.actions[0].type, "collect_evidence");
  assert.equal(result.recovery.autoExecutionAllowed, false);
  assert.equal(result.taskCompletion.verified, false);
});

test("blocks readiness when validated counter-evidence says a criterion is not met", async () => {
  const cognitiveResult = await makeCognitiveResult();
  const result = await evaluateCognitiveResult({
    cognitiveResult,
    retrieveKnowledge: async () => [sourceRecord],
    assessCriterion: async () => ({
      status: "not_satisfied",
      evidenceRecordIds: ["evaporation-source"],
      reason: "The criterion is not supported by this assessment."
    })
  });
  assert.equal(result.readiness, "blocked");
  assert.equal(result.evidence.status, "counter_evidence");
  assert.equal(result.plan.status, "held");
  assert.equal(result.taskCompletion.status, "not_verified");
});

test("rejects malformed, mismatched and already-executed input envelopes", async () => {
  const cognitiveResult = await makeCognitiveResult();
  const args = {
    cognitiveResult,
    retrieveKnowledge: async () => [sourceRecord],
    assessCriterion: assessSatisfied
  };
  await assert.rejects(() => evaluateCognitiveResult({ ...args, cognitiveResult: null }), /version 1 general-purpose/);
  await assert.rejects(() => evaluateCognitiveResult({
    ...args,
    cognitiveResult: { ...cognitiveResult, planning: { plan: { schemaVersion: 1, taskId: "wrong", actions: [{}] } } }
  }), /non-empty plan for the same task/);
  await assert.rejects(() => evaluateCognitiveResult({
    ...args,
    cognitiveResult: { ...cognitiveResult, stages: { ...cognitiveResult.stages, executionPerformed: true } }
  }), /unexecuted cognitive plan only/);
});

test("fails closed when evidence adapters are missing", async () => {
  const cognitiveResult = await makeCognitiveResult();
  await assert.rejects(() => evaluateCognitiveResult({ cognitiveResult }), /retrieveKnowledge adapter/);
  await assert.rejects(() => evaluateCognitiveResult({
    cognitiveResult, retrieveKnowledge: async () => [sourceRecord]
  }), /assessCriterion adapter/);
});
