import test from "node:test";
import assert from "node:assert/strict";
import { createGoalTask } from "./goal-task.mjs";
import { buildDeterministicPlan } from "./deterministic-planner.mjs";

const criteria = ["Booking is persisted", "Confirmation follows persistence"];
const task = createGoalTask({
  id: "planner-test-1",
  goal: "Create a booking and verify its confirmation",
  constraints: ["bookingId=B-3003"],
  successCriteria: criteria,
  createdAt: "2026-12-10T00:00:00.000Z"
});
const cognitive = {
  taskId: task.id,
  stages: { retrievalCompleted: true },
  knowledge: { validatedEvidence: [
    { id: "booking-policy", status: "validated", evidenceRefs: ["docs/booking-policy.md"] }
  ] }
};
function registry() {
  return new Map([
    ["booking.persist", { actionId: "booking.persist", risk: "low" }],
    ["booking.confirm", { actionId: "booking.confirm", risk: "low" }],
    ["booking.audit", { actionId: "booking.audit", risk: "low" }]
  ]);
}
function capabilities() {
  return [
    {
      actionId: "booking.confirm", risk: "low",
      satisfiesCriteria: [criteria[1]],
      dependsOn: ["booking.persist"],
      requiresValidatedKnowledge: ["booking-policy"],
      buildInput: ({ task }) => ({ bookingId: task.constraints[0].split("=")[1] })
    },
    {
      actionId: "booking.persist", risk: "low",
      satisfiesCriteria: [criteria[0]],
      requiresValidatedKnowledge: ["booking-policy"],
      buildInput: ({ task }) => ({ bookingId: task.constraints[0].split("=")[1] })
    },
    {
      actionId: "booking.audit", risk: "low",
      satisfiesCriteria: [],
      dependsOn: ["booking.persist"],
      buildInput: () => ({ mode: "verify" })
    }
  ];
}

test("builds a stable topological plan with exact criterion coverage and evidence lineage", () => {
  const result = buildDeterministicPlan({ task, cognitive, capabilities: capabilities(), registry: registry() });
  assert.deepEqual(result.plan.actions.map(item => item.actionId), ["booking.persist", "booking.confirm"]);
  assert.deepEqual(result.plan.actions[1].dependsOn, [result.plan.actions[0].stepId]);
  assert.deepEqual(result.plan.actions.map(item => item.satisfiesCriteria), [[criteria[0]], [criteria[1]]]);
  assert.deepEqual(result.trace.requiredEvidenceRecordIds, ["booking-policy"]);
  assert.equal(result.trace.derivedFromCognitiveOutput, true);
  assert.equal(result.trace.modelUsed, false);
  assert.deepEqual(result, buildDeterministicPlan({ task, cognitive, capabilities: capabilities(), registry: registry() }));
});

test("rejects uncovered or ambiguously covered success criteria", () => {
  const uncovered = capabilities().filter(item => item.actionId !== "booking.confirm");
  assert.throws(() => buildDeterministicPlan({ task, cognitive, capabilities: uncovered, registry: registry() }), /no registered capability covers/);
  const ambiguous = [...capabilities(), {
    actionId: "booking.confirm-copy", risk: "low", satisfiesCriteria: [criteria[1]],
    buildInput: () => ({})
  }];
  const expandedRegistry = new Map([...registry(), ["booking.confirm-copy", { risk: "low" }]]);
  assert.throws(() => buildDeterministicPlan({ task, cognitive, capabilities: ambiguous, registry: expandedRegistry }), /ambiguous capability coverage/);
});

test("includes dependencies and rejects missing dependency declarations or cycles", () => {
  const withAudit = [
    { ...capabilities()[0], dependsOn: ["booking.audit"] },
    capabilities()[1],
    capabilities()[2]
  ];
  const result = buildDeterministicPlan({ task, cognitive, capabilities: withAudit, registry: registry() });
  assert.deepEqual(result.plan.actions.map(item => item.actionId), ["booking.persist", "booking.audit", "booking.confirm"]);
  const cycle = [
    { ...capabilities()[0], dependsOn: ["booking.persist"] },
    { ...capabilities()[1], dependsOn: ["booking.confirm"] }
  ];
  assert.throws(() => buildDeterministicPlan({ task, cognitive, capabilities: cycle, registry: registry() }), /dependency cycle/);
});

test("requires matching cognitive output and existing validated evidence with source references", () => {
  assert.throws(() => buildDeterministicPlan({
    task, cognitive: { ...cognitive, taskId: "wrong-task" }, capabilities: capabilities(), registry: registry()
  }), /must belong to the supplied task/);
  const missingEvidence = { ...cognitive, knowledge: { validatedEvidence: [] } };
  assert.throws(() => buildDeterministicPlan({
    task, cognitive: missingEvidence, capabilities: capabilities(), registry: registry()
  }), /required validated knowledge is unavailable/);
  const unsupported = { ...cognitive, knowledge: { validatedEvidence: [
    { id: "booking-policy", status: "validated", evidenceRefs: [] }
  ] } };
  assert.throws(() => buildDeterministicPlan({
    task, cognitive: unsupported, capabilities: capabilities(), registry: registry()
  }), /required validated knowledge is unavailable/);
});

test("rejects unregistered actions, risk mismatches and invalid input factories", () => {
  const missing = capabilities().filter(item => item.actionId !== "booking.confirm");
  assert.throws(() => buildDeterministicPlan({
    task, cognitive, capabilities: [{ ...missing[0], actionId: "not.registered", satisfiesCriteria: criteria }], registry: registry()
  }), /not registered/);
  const riskMismatch = capabilities().map(item => item.actionId === "booking.persist" ? { ...item, risk: "consequential" } : item);
  assert.throws(() => buildDeterministicPlan({ task, cognitive, capabilities: riskMismatch, registry: registry() }), /risk differs/);
  const badInput = capabilities().map(item => item.actionId === "booking.persist" ? { ...item, buildInput: () => "not-object" } : item);
  assert.throws(() => buildDeterministicPlan({ task, cognitive, capabilities: badInput, registry: registry() }), /must return a JSON object/);
});

test("enforces the planner's action and payload limits", () => {
  const manyCriteria = Array.from({ length: 20 }, (_, i) => "criterion " + i);
  const manyTask = createGoalTask({
    id: "planner-limit", goal: "Plan many actions", successCriteria: manyCriteria,
    createdAt: "2026-12-10T00:00:00.000Z"
  });
  const manyCapabilities = manyCriteria.map((criterion, index) => ({
    actionId: "action." + index, risk: "low", satisfiesCriteria: [criterion], buildInput: () => ({})
  }));
  const manyRegistry = new Map(manyCapabilities.map(item => [item.actionId, { risk: item.risk }]));
  const manyCognitive = { taskId: manyTask.id, stages: { retrievalCompleted: true }, knowledge: { validatedEvidence: [] } };
  assert.equal(buildDeterministicPlan({
    task: manyTask, cognitive: manyCognitive, capabilities: manyCapabilities, registry: manyRegistry
  }).plan.actions.length, 20);
  const oversized = capabilities().map(item => item.actionId === "booking.persist" ?
    { ...item, buildInput: () => ({ value: "x".repeat(70_000) }) } : item);
  assert.throws(() => buildDeterministicPlan({ task, cognitive, capabilities: oversized, registry: registry() }), /64 KiB limit/);
});
