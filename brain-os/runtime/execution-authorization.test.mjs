import test from "node:test";
import assert from "node:assert/strict";
import { createGoalTask } from "./goal-task.mjs";
import { createActionRegistry } from "./bounded-executor.mjs";
import {
  createExecutionApprovalBinding, reviewPlanExecution, executeApprovedPlan
} from "./execution-authorization.mjs";

const task = createGoalTask({
  id: "execution-gate-1",
  goal: "Complete a synthetic booking workflow",
  constraints: ["Use local synthetic actions only"],
  successCriteria: ["Booking persists", "Confirmation follows persistence"],
  createdAt: "2026-12-10T10:00:00.000Z"
});
const plan = {
  schemaVersion: 1, taskId: task.id,
  actions: [
    { stepId: "execution-gate-1:step:1", actionId: "booking.persist", input: { bookingId: "SYN-1" }, dependsOn: [], risk: "low" },
    { stepId: "execution-gate-1:step:2", actionId: "booking.confirm", input: { bookingId: "SYN-1" }, dependsOn: ["execution-gate-1:step:1"], risk: "consequential" }
  ]
};
const binding = createExecutionApprovalBinding({ task, plan });
const baseReview = {
  decision: "approve",
  reviewerId: "operator:test",
  reviewedAt: "2026-12-10T10:15:00.000Z",
  expiresAt: "2026-12-10T10:25:00.000Z",
  binding,
  approvedStepIds: plan.actions.map(step => step.stepId),
  allowedActionIds: [...new Set(plan.actions.map(step => step.actionId))]
};
const approved = reviewPlanExecution({ task, plan, review: baseReview });

function makeRegistry(calls) {
  return createActionRegistry([
    { actionId: "booking.persist", risk: "low", execute: async ({ input }) => { calls.push("persist:" + input.bookingId); return { persisted: true }; } },
    { actionId: "booking.confirm", risk: "consequential", execute: async ({ input }) => { calls.push("confirm:" + input.bookingId); return { confirmation: "SYNTHETIC" }; } }
  ]);
}

test("approval is explicit, exact-plan bound, time-limited and separate from replanning", () => {
  assert.equal(approved.status, "approved_for_execution");
  assert.equal(approved.executionAuthorized, true);
  assert.equal(approved.replanningAuthorized, false);
  assert.equal(approved.approvalRecord.binding.planDigest, binding.planDigest);
  assert.equal(approved.approvalRecord.approvedStepIds.length, 2);
});

test("rejects a denied decision and an incomplete or expanded approval scope", () => {
  const rejected = reviewPlanExecution({ task, plan, review: { ...baseReview, decision: "reject" } });
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.executionAuthorized, false);
  const partial = reviewPlanExecution({ task, plan, review: { ...baseReview, approvedStepIds: [plan.actions[0].stepId] } });
  assert.equal(partial.status, "stale");
  const expanded = reviewPlanExecution({ task, plan, review: { ...baseReview, allowedActionIds: [...baseReview.allowedActionIds, "other.action"] } });
  assert.equal(expanded.status, "stale");
});

test("rejects changed task or plan, expired approval and approval before its review time", async () => {
  const calls = [];
  const registry = makeRegistry(calls);
  const changedPlan = { ...plan, actions: [{ ...plan.actions[0], input: { bookingId: "OTHER" } }, plan.actions[1]] };
  await assert.rejects(() => executeApprovedPlan({
    task, plan: changedPlan, approvalResult: approved, registry, now: "2026-12-10T10:16:00.000Z"
  }), /exact task and plan/);
  await assert.rejects(() => executeApprovedPlan({
    task, plan, approvalResult: approved, registry, now: "2026-12-10T10:26:00.000Z"
  }), /not currently valid/);
  await assert.rejects(() => executeApprovedPlan({
    task, plan, approvalResult: approved, registry, now: "2026-12-10T10:14:00.000Z"
  }), /not currently valid/);
  assert.deepEqual(calls, []);
});

test("executes only the exact approved plan sequentially through registered local adapters", async () => {
  const calls = [];
  const result = await executeApprovedPlan({
    task, plan, approvalResult: approved, registry: makeRegistry(calls),
    now: "2026-12-10T10:16:00.000Z"
  });
  assert.deepEqual(calls, ["persist:SYN-1", "confirm:SYN-1"]);
  assert.equal(result.status, "execution_completed");
  assert.equal(result.execution.stopReason, "completed");
  assert.equal(result.execution.results.length, 2);
  assert.equal(result.replanningAuthorized, false);
});

test("fails closed when the registry risk differs from the approved plan", async () => {
  const calls = [];
  const registry = createActionRegistry([
    { actionId: "booking.persist", risk: "low", execute: async () => { calls.push("persist"); return {}; } },
    { actionId: "booking.confirm", risk: "low", execute: async () => { calls.push("confirm"); return {}; } }
  ]);
  await assert.rejects(() => executeApprovedPlan({
    task, plan, approvalResult: approved, registry, now: "2026-12-10T10:16:00.000Z"
  }), /risk differs/);
  assert.deepEqual(calls, []);
});

test("rejects expired windows, duplicate approvals and invalid dependency order", () => {
  assert.throws(() => reviewPlanExecution({
    task, plan, review: { ...baseReview, expiresAt: "2026-12-10T10:40:00.000Z" }
  }), /within 15 minutes/);
  assert.throws(() => reviewPlanExecution({
    task, plan, review: baseReview, priorApprovals: [approved.approvalRecord]
  }), /duplicate execution approval/);
  const reversed = { ...plan, actions: [plan.actions[1], plan.actions[0]] };
  assert.throws(() => createExecutionApprovalBinding({ task, plan: reversed }), /dependencies must exist and precede/);
});

test("execution cannot proceed without an explicit valid approval result", async () => {
  const calls = [];
  await assert.rejects(() => executeApprovedPlan({
    task, plan, approvalResult: { status: "approved_for_replanning", executionAuthorized: false },
    registry: makeRegistry(calls), now: "2026-12-10T10:16:00.000Z"
  }), /explicit execution approval/);
  assert.deepEqual(calls, []);
});
