import { createGoalTask } from "./goal-task.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { evaluateTaskAndPlanRecovery } from "./task-evaluator.mjs";

const task = createGoalTask({
  id: "booking-eval-1", goal: "Verify booking confirmation",
  constraints: ["Use only persisted verification evidence"],
  successCriteria: ["Booking is persisted", "Confirmation is emitted"],
  createdAt: "2026-12-09T12:00:00.000Z"
});
const provenance = { sourceType: "experiment", sourceRef: "fixture:evaluation", recordedAt: "2026-12-09T12:00:00.000Z" };
const evidence = [
  { id: "persisted", content: "Booking record persisted", kind: "observation", status: "validated", confidence: 0.99, tags: [], provenance, evidenceRefs: ["booking/store.test.mjs"] },
  { id: "confirmation", content: "Confirmation event emitted", kind: "event", status: "validated", confidence: 0.98, tags: [], provenance, evidenceRefs: ["booking/events.test.mjs"] },
  { id: "guess", content: "Confirmation probably emitted", kind: "hypothesis", status: "hypothesis", confidence: 0.99, tags: [], provenance, evidenceRefs: [] }
];
const retrieveKnowledge = async () => evidence;

test("marks task completed only when every criterion has validated evidence", async () => {
  const result = await evaluateTaskAndPlanRecovery({
    task, retrieveKnowledge,
    assessCriterion: async ({ criterion }) => ({
      status: "satisfied",
      evidenceRecordIds: [criterion.includes("persisted") ? "persisted" : "confirmation"]
    }),
    execution: { taskId: task.id, mode: "execute", stopReason: "completed", results: [{ status: "completed" }] }
  });
  assert.equal(result.completion.status, "completed");
  assert.equal(result.completion.verified, true);
  assert.equal(result.summary.satisfied, 2);
  assert.equal(result.recovery.required, false);
  assert.equal(result.executionTrace.completedActions, 1);
});

test("does not allow a hypothesis or missing evidence ID to satisfy a criterion", async () => {
  const result = await evaluateTaskAndPlanRecovery({
    task: { ...task, successCriteria: [task.successCriteria[0]] },
    retrieveKnowledge,
    assessCriterion: async () => ({ status: "satisfied", evidenceRecordIds: ["guess"] })
  });
  assert.equal(result.completion.status, "needs_evidence");
  assert.equal(result.assessments[0].status, "unknown");
  assert.equal(result.recovery.required, true);
});

test("creates a recovery proposal when validated counter-evidence shows a criterion is not met", async () => {
  const result = await evaluateTaskAndPlanRecovery({
    task: { ...task, successCriteria: [task.successCriteria[0]] },
    retrieveKnowledge,
    assessCriterion: async () => ({ status: "not_satisfied", evidenceRecordIds: ["persisted"], reason: "Fixture marks store unavailable." })
  });
  assert.equal(result.completion.status, "incomplete");
  assert.equal(result.recovery.actions[0].status, "proposed");
  assert.match(result.recovery.actions[0].action, /Revise the task plan/);
});

test("fails closed when assessor returns unsupported status or no evidence", async () => {
  await assert.rejects(() => evaluateTaskAndPlanRecovery({
    task: { ...task, successCriteria: ["one"] }, retrieveKnowledge,
    assessCriterion: async () => ({ status: "complete", evidenceRecordIds: ["persisted"] })
  }), /invalid status/);
  const result = await evaluateTaskAndPlanRecovery({
    task: { ...task, successCriteria: ["one"] }, retrieveKnowledge,
    assessCriterion: async () => ({ status: "satisfied", evidenceRecordIds: [] })
  });
  assert.equal(result.assessments[0].status, "unknown");
  assert.equal(result.completion.verified, false);
});

test("rejects mismatched execution traces and oversized criterion sets", async () => {
  await assert.rejects(() => evaluateTaskAndPlanRecovery({
    task, retrieveKnowledge, assessCriterion: async () => ({ status: "unknown" }),
    execution: { taskId: "another-task" }
  }), /taskId must match/);
  await assert.rejects(() => evaluateTaskAndPlanRecovery({
    task: createGoalTask({
      id: task.id, goal: task.goal, constraints: [...task.constraints],
      successCriteria: Array.from({ length: 21 }, (_, i) => "criterion " + i),
      createdAt: task.createdAt
    }),
    retrieveKnowledge, assessCriterion: async () => ({ status: "unknown" })
  }), /at most 20 items/);
});

test("rejects missing adapters and malformed retrieved evidence", async () => {
  await assert.rejects(() => evaluateTaskAndPlanRecovery({ task }), /retrieveKnowledge adapter/);
  await assert.rejects(() => evaluateTaskAndPlanRecovery({
    task, retrieveKnowledge: async () => [null], assessCriterion: async () => ({ status: "unknown" })
  }), /knowledge record is required/);
});
