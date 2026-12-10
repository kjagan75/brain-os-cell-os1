import test from "node:test";
import assert from "node:assert/strict";
import { createGoalTask } from "./goal-task.mjs";
import { createRecoveryReviewBinding, reviewRecoveryProposal } from "./recovery-review.mjs";
import { replanApprovedRecovery } from "./recovery-to-replanning.mjs";

const task = createGoalTask({
  id: "booking-replan-1",
  goal: "Complete a synthetic booking workflow",
  constraints: ["Use local synthetic actions only"],
  successCriteria: ["Booking persists", "Confirmation follows persistence"],
  createdAt: "2026-12-10T10:00:00.000Z"
});
const originalPlan = {
  schemaVersion: 1, taskId: task.id,
  actions: [{
    stepId: "booking-replan-1:step:1", actionId: "booking.persist",
    input: { bookingId: "BOOKING-1" }, dependsOn: [],
    satisfiesCriteria: ["Booking persists"], evidenceRecordIds: ["booking-policy"], risk: "low"
  }]
};
const proposal = {
  proposalId: "booking-replan-1:criterion:2:recovery",
  type: "collect_evidence", status: "proposed",
  requiresHumanApproval: true, autoExecutable: false,
  affectedCriterionIds: ["booking-replan-1:criterion:2"],
  relatedActionIds: ["booking.persist"]
};
const cognitive = {
  taskId: task.id,
  stages: { retrievalCompleted: true },
  knowledge: { validatedEvidence: [{
    id: "booking-policy", status: "validated", evidenceRefs: ["policy:test"]
  }] }
};
const capabilities = [
  {
    actionId: "booking.persist", risk: "low",
    satisfiesCriteria: ["Booking persists"],
    requiresValidatedKnowledge: ["booking-policy"],
    buildInput: () => ({ bookingId: "BOOKING-1" })
  },
  {
    actionId: "booking.confirm", risk: "low",
    satisfiesCriteria: ["Confirmation follows persistence"],
    dependsOn: ["booking.persist"],
    requiresValidatedKnowledge: ["booking-policy"],
    buildInput: () => ({ bookingId: "BOOKING-1", mode: "synthetic" })
  }
];
const registry = new Map(capabilities.map(item => [item.actionId, { risk: item.risk }]));
const binding = createRecoveryReviewBinding({ task, plan: originalPlan, proposal });
const approved = reviewRecoveryProposal({
  task, plan: originalPlan, proposal,
  review: {
    decision: "approve", reviewerId: "operator:test",
    reviewedAt: "2026-12-10T10:15:00.000Z", binding
  }
});

test("replans only from a current approved review and compares original with revised plan", () => {
  const result = replanApprovedRecovery({
    task, originalPlan, proposal, reviewResult: approved,
    cognitive, capabilities, registry
  });
  assert.equal(result.status, "replanned");
  assert.deepEqual(result.comparison.addedActionIds, ["booking.confirm"]);
  assert.deepEqual(result.comparison.unchangedActionIds, ["booking.persist"]);
  assert.deepEqual(result.revisedPlan.actions[1].dependsOn, ["booking-replan-1:step:1"]);
  assert.deepEqual(result.comparison.proposalAffectedCriterionIds, ["booking-replan-1:criterion:2"]);
});

test("rejected, revision-requested and stale reviews fail closed", () => {
  for (const status of ["rejected", "needs_revision", "stale"]) {
    const denied = {
      ...approved, status, replanningAuthorized: false, executionAuthorized: false,
      reviewRecord: { ...approved.reviewRecord, status }
    };
    assert.throws(() => replanApprovedRecovery({
      task, originalPlan, proposal, reviewResult: denied, cognitive, capabilities, registry
    }), /current V0.2-4 approved/);
  }
});

test("changed task, original plan or proposal invalidates the approval binding", () => {
  const variants = [
    { task: createGoalTask({ ...task, constraints: ["changed"], createdAt: task.createdAt }) },
    { originalPlan: { ...originalPlan, actions: [{ ...originalPlan.actions[0], input: { bookingId: "OTHER" } }] } },
    { proposal: { ...proposal, relatedActionIds: ["different.action"] } }
  ];
  for (const variant of variants) {
    assert.throws(() => replanApprovedRecovery({
      task, originalPlan, proposal, reviewResult: approved, cognitive, capabilities, registry,
      ...variant
    }), /current V0.2-4 approved/);
  }
});

test("replanning cannot authorize or perform execution or mutate knowledge", () => {
  const result = replanApprovedRecovery({
    task, originalPlan, proposal, reviewResult: approved, cognitive, capabilities, registry
  });
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.executionPerformed, false);
  assert.equal(result.knowledgeMutated, false);
  assert.equal(result.revisedPlan.actions.length, 2);
});

test("a review object with execution authority is rejected", () => {
  assert.throws(() => replanApprovedRecovery({
    task, originalPlan, proposal,
    reviewResult: { ...approved, executionAuthorized: true },
    cognitive, capabilities, registry
  }), /current V0.2-4 approved/);
});
