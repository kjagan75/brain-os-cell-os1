import test from "node:test";
import assert from "node:assert/strict";
import { createGoalTask } from "./goal-task.mjs";
import { createRecoveryReviewBinding, reviewRecoveryProposal } from "./recovery-review.mjs";

const task = createGoalTask({
  id: "booking-review-1",
  goal: "Complete a booking workflow",
  constraints: ["Use local synthetic actions only"],
  successCriteria: ["Booking persists"],
  createdAt: "2026-12-10T09:00:00.000Z"
});
const plan = {
  schemaVersion: 1,
  taskId: task.id,
  actions: [{
    stepId: "persist",
    actionId: "booking.persist",
    input: { bookingId: "BOOKING-1" },
    dependsOn: [],
    satisfiesCriteria: ["Booking persists"],
    evidenceRecordIds: ["booking-policy"],
    risk: "low"
  }]
};
const proposal = {
  proposalId: "booking-review-1:criterion:1:recovery",
  actionId: "booking-review-1:criterion:1:recovery",
  type: "collect_evidence",
  cause: "insufficient_validated_evidence",
  criterionId: "booking-review-1:criterion:1",
  criterion: "Booking persists",
  affectedCriterionIds: ["booking-review-1:criterion:1"],
  relatedActionIds: ["booking.persist"],
  action: "Collect independent evidence.",
  requiresHumanApproval: true,
  autoExecutable: false,
  status: "proposed"
};
const binding = createRecoveryReviewBinding({ task, plan, proposal });
const baseReview = {
  decision: "approve",
  reviewerId: "operator:reviewer-1",
  reviewedAt: "2026-12-10T09:15:00.000Z",
  binding
};

test("binds a review to exact task, proposal and plan digests", () => {
  assert.equal(binding.taskId, task.id);
  assert.equal(binding.proposalId, proposal.proposalId);
  assert.match(binding.taskDigest, /^[a-f0-9]{64}$/);
  assert.match(binding.planDigest, /^[a-f0-9]{64}$/);
  assert.match(binding.proposalDigest, /^[a-f0-9]{64}$/);
});

test("approval authorizes replanning only, never execution", () => {
  const result = reviewRecoveryProposal({ task, plan, proposal, review: baseReview });
  assert.equal(result.status, "approved_for_replanning");
  assert.equal(result.replanningAuthorized, true);
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.reviewRecord.reviewerId, "operator:reviewer-1");
});

test("rejection and request-revision decisions do not authorize replanning", () => {
  const rejected = reviewRecoveryProposal({
    task, plan, proposal, review: { ...baseReview, decision: "reject" }
  });
  const revision = reviewRecoveryProposal({
    task, plan, proposal, review: { ...baseReview, decision: "request_revision" }
  });
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.replanningAuthorized, false);
  assert.equal(revision.status, "needs_revision");
  assert.equal(revision.replanningAuthorized, false);
});

test("marks a review stale when task, plan or proposal changes", () => {
  const changedPlan = { ...plan, actions: [{ ...plan.actions[0], input: { bookingId: "BOOKING-2" } }] };
  const changedProposal = { ...proposal, action: "Different recovery action." };
  const changedTask = createGoalTask({
    ...task,
    id: task.id,
    constraints: ["Use a different constraint"],
    successCriteria: [...task.successCriteria],
    createdAt: task.createdAt
  });
  for (const changed of [
    { task: changedTask, plan, proposal },
    { task, plan: changedPlan, proposal },
    { task, plan, proposal: changedProposal }
  ]) {
    const result = reviewRecoveryProposal({ ...changed, review: baseReview });
    assert.equal(result.status, "stale");
    assert.equal(result.replanningAuthorized, false);
    assert.equal(result.executionAuthorized, false);
  }
});

test("rejects malformed or mismatched review bindings without authorizing anything", () => {
  const wrongProposalBinding = reviewRecoveryProposal({
    task, plan, proposal, review: { ...baseReview, binding: { ...binding, proposalId: "other" } }
  });
  assert.equal(wrongProposalBinding.status, "stale");
  assert.equal(wrongProposalBinding.replanningAuthorized, false);
  const staleBinding = { ...binding, planDigest: "0".repeat(64) };
  const result = reviewRecoveryProposal({
    task, plan, proposal, review: { ...baseReview, binding: staleBinding }
  });
  assert.equal(result.status, "stale");
  assert.equal(result.replanningAuthorized, false);
});

test("requires reviewer identity, timestamp, a pending proposal and a versioned plan", () => {
  assert.throws(() => reviewRecoveryProposal({
    task, plan, proposal, review: { ...baseReview, reviewerId: " " }
  }), /review requires a valid decision/);
  assert.throws(() => reviewRecoveryProposal({
    task, plan, proposal, review: { ...baseReview, reviewedAt: "not-a-date" }
  }), /review requires a valid decision/);
  assert.throws(() => reviewRecoveryProposal({
    task, plan, proposal: { ...proposal, status: "approved" }, review: baseReview
  }), /pending, human-gated/);
  assert.throws(() => createRecoveryReviewBinding({
    task, plan: { ...plan, schemaVersion: 2 }, proposal
  }), /version 1 plan/);
});

test("rejects duplicate review records", () => {
  const first = reviewRecoveryProposal({ task, plan, proposal, review: baseReview });
  assert.throws(() => reviewRecoveryProposal({
    task, plan, proposal, review: baseReview, priorReviews: [first.reviewRecord]
  }), /duplicate recovery review/);
});

test("review record is immutable and does not invoke an executor", () => {
  const result = reviewRecoveryProposal({ task, plan, proposal, review: baseReview });
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.reviewRecord), true);
  assert.equal(Object.isFrozen(result.reviewRecord.binding), true);
  assert.deepEqual(Object.keys(result).sort(), [
    "executionAuthorized", "replanningAuthorized", "reviewRecord", "status"
  ]);
});
