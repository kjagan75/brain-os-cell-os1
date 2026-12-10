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
  assert.equal(result.recovery.status, "not_required");
  assert.equal(result.recovery.autoExecutionAllowed, false);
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
  assert.equal(result.recovery.actions[0].type, "collect_evidence");
  assert.equal(result.recovery.actions[0].cause, "insufficient_validated_evidence");
  assert.equal(result.recovery.actions[0].requiresHumanApproval, true);
  assert.equal(result.recovery.actions[0].autoExecutable, false);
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
  assert.equal(result.recovery.actions[0].type, "revise_plan");
  assert.equal(result.recovery.actions[0].cause, "validated_counter_evidence");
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
  assert.throws(() => createGoalTask({
    id: task.id, goal: task.goal, constraints: [...task.constraints],
    successCriteria: Array.from({ length: 21 }, (_, i) => "criterion " + i),
    createdAt: task.createdAt
  }), /at most 20 items/);
});

test("rejects missing adapters and malformed retrieved evidence", async () => {
  await assert.rejects(() => evaluateTaskAndPlanRecovery({ task }), /retrieveKnowledge adapter/);
  await assert.rejects(() => evaluateTaskAndPlanRecovery({
    task, retrieveKnowledge: async () => [null], assessCriterion: async () => ({ status: "unknown" })
  }), /knowledge record is required/);
});


const reconciledPlan = {
  schemaVersion: 1, taskId: task.id,
  actions: [
    { stepId: "persist", actionId: "booking.persist", satisfiesCriteria: [task.successCriteria[0]], dependsOn: [] },
    { stepId: "confirm", actionId: "booking.confirm", satisfiesCriteria: [task.successCriteria[1]], dependsOn: ["persist"] }
  ]
};
const completeExecution = {
  taskId: task.id, mode: "execute", stopReason: "completed",
  results: [
    { stepId: "persist", actionId: "booking.persist", status: "completed" },
    { stepId: "confirm", actionId: "booking.confirm", status: "completed" }
  ]
};
const saysSatisfied = async ({ criterion }) => ({
  status: "satisfied",
  evidenceRecordIds: [criterion.includes("persisted") ? "persisted" : "confirmation"]
});

test("reconciles every planned action and dependency before accepting completion", async () => {
  const result = await evaluateTaskAndPlanRecovery({
    task, plan: reconciledPlan, execution: completeExecution,
    retrieveKnowledge, assessCriterion: saysSatisfied
  });
  assert.equal(result.completion.status, "completed");
  assert.equal(result.executionTrace.planReconciliation.status, "complete");
  assert.equal(result.executionTrace.planReconciliation.plannedActions, 2);
  assert.equal(result.executionTrace.planReconciliation.completedActions, 2);
});

test("does not accept satisfied claims when a planned action failed", async () => {
  const failed = {
    ...completeExecution, stopReason: "action-failed",
    results: [
      completeExecution.results[0],
      { ...completeExecution.results[1], status: "failed" }
    ]
  };
  const result = await evaluateTaskAndPlanRecovery({
    task, plan: reconciledPlan, execution: failed,
    retrieveKnowledge, assessCriterion: saysSatisfied
  });
  assert.equal(result.completion.verified, false);
  assert.equal(result.executionTrace.planReconciliation.status, "incomplete");
  assert.equal(result.assessments[0].status, "satisfied");
  assert.equal(result.assessments[1].status, "unknown");
  assert.match(result.recovery.actions[0].action, /planned action results/);
  assert.equal(result.recovery.actions[0].type, "repair_execution");
  assert.equal(result.recovery.actions[0].cause, "action_failed");
});

test("does not accept completion when planned steps were never executed", async () => {
  const partial = {
    ...completeExecution, stopReason: "human-approval-required",
    results: [completeExecution.results[0]]
  };
  const result = await evaluateTaskAndPlanRecovery({
    task, plan: reconciledPlan, execution: partial,
    retrieveKnowledge, assessCriterion: saysSatisfied
  });
  assert.equal(result.executionTrace.planReconciliation.unexecutedStepIds[0], "confirm");
  assert.equal(result.completion.verified, false);
});

test("detects dependency-order violations and missing criterion coverage", async () => {
  const reversed = {
    ...completeExecution,
    results: [completeExecution.results[1], completeExecution.results[0]]
  };
  const result = await evaluateTaskAndPlanRecovery({
    task, plan: reconciledPlan, execution: reversed,
    retrieveKnowledge, assessCriterion: saysSatisfied
  });
  assert.equal(result.executionTrace.planReconciliation.dependencyIssues.length, 1);
  assert.equal(result.completion.verified, false);

  const uncoveredPlan = {
    schemaVersion: 1, taskId: task.id,
    actions: [{ stepId: "persist", actionId: "booking.persist", satisfiesCriteria: [task.successCriteria[0]], dependsOn: [] }]
  };
  const onlyPersist = {
    ...completeExecution,
    results: [completeExecution.results[0]]
  };
  const uncovered = await evaluateTaskAndPlanRecovery({
    task, plan: uncoveredPlan, execution: onlyPersist,
    retrieveKnowledge, assessCriterion: saysSatisfied
  });
  assert.equal(uncovered.assessments[1].status, "unknown");
});

test("rejects unexpected, duplicate and mismatched execution results", async () => {
  await assert.rejects(() => evaluateTaskAndPlanRecovery({
    task, plan: reconciledPlan,
    execution: { ...completeExecution, results: [...completeExecution.results, { stepId: "rogue", actionId: "rogue", status: "completed" }] },
    retrieveKnowledge, assessCriterion: saysSatisfied
  }), /unplanned step/);
  await assert.rejects(() => evaluateTaskAndPlanRecovery({
    task, plan: reconciledPlan,
    execution: { ...completeExecution, results: [...completeExecution.results, completeExecution.results[0]] },
    retrieveKnowledge, assessCriterion: saysSatisfied
  }), /duplicate step result/);
  await assert.rejects(() => evaluateTaskAndPlanRecovery({
    task, plan: reconciledPlan,
    execution: { ...completeExecution, results: [{ ...completeExecution.results[0], actionId: "other" }, completeExecution.results[1]] },
    retrieveKnowledge, assessCriterion: saysSatisfied
  }), /does not match planned action/);
});


test("keeps unaffected criteria assessed but blocks overall completion on a failed helper action", async () => {
  const planWithHelper = {
    ...reconciledPlan,
    actions: [
      ...reconciledPlan.actions,
      { stepId: "audit", actionId: "booking.audit", satisfiesCriteria: [], dependsOn: ["confirm"] }
    ]
  };
  const executionWithHelperFailure = {
    ...completeExecution, stopReason: "action-failed",
    results: [
      ...completeExecution.results,
      { stepId: "audit", actionId: "booking.audit", status: "failed" }
    ]
  };
  const result = await evaluateTaskAndPlanRecovery({
    task, plan: planWithHelper, execution: executionWithHelperFailure,
    retrieveKnowledge, assessCriterion: saysSatisfied
  });
  assert.equal(result.summary.satisfied, 2);
  assert.equal(result.completion.status, "incomplete");
  assert.equal(result.completion.verified, false);
  const planRecovery = result.recovery.actions.find(item => item.criterion === "Execution plan");
  assert.deepEqual(planRecovery.relatedActionIds, ["booking.audit"]);
  assert.equal(planRecovery.type, "repair_execution");
  assert.equal(planRecovery.cause, "unassociated_action_incomplete");
  assert.equal(planRecovery.requiresHumanApproval, true);
  assert.equal(planRecovery.autoExecutable, false);
});
