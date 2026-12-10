import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createGoalTask } from "./goal-task.mjs";
import { createExecutionApprovalBinding, reviewPlanExecution } from "./execution-authorization.mjs";
import { createActionRegistry } from "./bounded-executor.mjs";
import { SqliteExecutionApprovalLedger, executeDurablyApprovedPlan } from "./sqlite-execution-approval-ledger.mjs";

const task = createGoalTask({
  id: "ledger-task-1", goal: "Prepare a synthetic booking",
  successCriteria: ["booking workflow is prepared"],
  createdAt: "2026-12-10T10:00:00.000Z"
});
const plan = {
  schemaVersion: 1, taskId: task.id,
  actions: [{ stepId: "step-1", actionId: "synthetic.prepare", risk: "low", dependsOn: [] }]
};
const reviewedAt = "2026-12-10T10:01:00.000Z";
const expiresAt = "2026-12-10T10:10:00.000Z";
const binding = createExecutionApprovalBinding({ task, plan });
const approved = reviewPlanExecution({
  task, plan, review: {
    decision: "approve", reviewerId: "reviewer-1", reviewerIssuer: "test-host", reviewedAt, expiresAt, binding,
    approvedStepIds: ["step-1"], allowedActionIds: ["synthetic.prepare"]
  }
});
const attestation = Object.freeze({ token: "host-issued-test-attestation" });
const verifiedIdentity = {
  principalId: "reviewer-1", issuer: "test-host",
  authMethod: "test-auth", authenticatedAt: reviewedAt, assertionId: "assertion-1"
};
const verifyReviewerAttestation = (candidate, context) =>
  candidate?.token === attestation.token && context.reviewerId === "reviewer-1" && context.reviewerIssuer === "test-host"
    ? verifiedIdentity : null;
async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-approval-ledger-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "approvals.sqlite");
}
async function createLedger(filePath) {
  const ledger = await new SqliteExecutionApprovalLedger({ filePath, verifyReviewerAttestation }).open();
  ledger.create({ approvalRecord: approved.approvalRecord, reviewerAttestation: attestation, createdAt: reviewedAt });
  return ledger;
}

test("stores approved decision and verified reviewer attestation durably", async t => {
  const path = await fixture(t);
  const ledger = await createLedger(path);
  const record = ledger.get(approved.approvalRecord.approvalId);
  assert.equal(record.state, "pending");
  assert.equal(record.reviewerIdentity.principalId, "reviewer-1");
  assert.equal(record.reviewerIdentity.issuer, "test-host");
  ledger.close();
  const reopened = await new SqliteExecutionApprovalLedger({ filePath: path, verifyReviewerAttestation }).open();
  assert.equal(reopened.get(record.approvalId).state, "pending");
  reopened.close();
});

test("atomically consumes an approval once and rejects replay", async t => {
  const ledger = await createLedger(await fixture(t));
  const approvalId = approved.approvalRecord.approvalId;
  const consumed = ledger.consume({
    approvalId, task, plan, executionId: "execution-1", now: "2026-12-10T10:02:00.000Z"
  });
  assert.equal(consumed.state, "consumed");
  assert.throws(() => ledger.consume({
    approvalId, task, plan, executionId: "execution-replay", now: "2026-12-10T10:02:01.000Z"
  }), /already been consumed/);
  ledger.close();
});

test("only one of two concurrent consumers can claim the same approval", async t => {
  const path = await fixture(t);
  const a = await createLedger(path);
  const b = await new SqliteExecutionApprovalLedger({ filePath: path }).open();
  const outcomes = await Promise.allSettled([
    Promise.resolve().then(() => a.consume({
      approvalId: approved.approvalRecord.approvalId, task, plan,
      executionId: "concurrent-a", now: "2026-12-10T10:02:00.000Z"
    })),
    Promise.resolve().then(() => b.consume({
      approvalId: approved.approvalRecord.approvalId, task, plan,
      executionId: "concurrent-b", now: "2026-12-10T10:02:00.000Z"
    }))
  ]);
  assert.equal(outcomes.filter(item => item.status === "fulfilled").length, 1);
  assert.equal(outcomes.filter(item => item.status === "rejected").length, 1);
  a.close(); b.close();
});

test("changed task or plan cannot consume an approval", async t => {
  const ledger = await createLedger(await fixture(t));
  const changedPlan = structuredClone(plan);
  changedPlan.actions[0].actionId = "synthetic.other";
  assert.throws(() => ledger.consume({
    approvalId: approved.approvalRecord.approvalId, task, plan: changedPlan,
    executionId: "changed-plan", now: "2026-12-10T10:02:00.000Z"
  }), /binding is stale/);
  const changedTask = createGoalTask({
    id: task.id, goal: "Different task", successCriteria: task.successCriteria,
    createdAt: task.createdAt
  });
  assert.throws(() => ledger.consume({
    approvalId: approved.approvalRecord.approvalId, task: changedTask, plan,
    executionId: "changed-task", now: "2026-12-10T10:02:00.000Z"
  }), /binding is stale/);
  assert.equal(ledger.get(approved.approvalRecord.approvalId).state, "pending");
  ledger.close();
});

test("expired and not-yet-valid approvals fail closed", async t => {
  const ledger = await createLedger(await fixture(t));
  const approvalId = approved.approvalRecord.approvalId;
  assert.throws(() => ledger.consume({
    approvalId, task, plan, executionId: "early", now: "2026-12-10T10:00:59.000Z"
  }), /expired or not yet valid/);
  assert.throws(() => ledger.consume({
    approvalId, task, plan, executionId: "late", now: "2026-12-10T10:10:01.000Z"
  }), /expired or not yet valid/);
  assert.equal(ledger.get(approvalId).state, "pending");
  ledger.close();
});

test("rejects unverified or mismatched reviewer identity", async t => {
  const ledger = await new SqliteExecutionApprovalLedger({ filePath: await fixture(t), verifyReviewerAttestation }).open();
  assert.throws(() => ledger.create({
    approvalRecord: approved.approvalRecord, reviewerAttestation: { token: "forged" }, createdAt: reviewedAt
  }), /verified reviewer identity/);
  assert.throws(() => ledger.create({
    approvalRecord: approved.approvalRecord, reviewerAttestation: { token: "host-issued-test-attestation", principalId: "someone-else" }, createdAt: reviewedAt
  }), /does not match/);
  ledger.close();
});

test("only the matching consumed execution can be finalized once", async t => {
  const ledger = await createLedger(await fixture(t));
  const approvalId = approved.approvalRecord.approvalId;
  ledger.consume({ approvalId, task, plan, executionId: "execution-final", now: "2026-12-10T10:02:00.000Z" });
  assert.throws(() => ledger.complete({
    approvalId, executionId: "wrong-execution", result: { status: "ok" }
  }), /matching consumed execution/);
  const completed = ledger.complete({
    approvalId, executionId: "execution-final", result: { status: "synthetic_success" }
  });
  assert.equal(completed.state, "completed");
  assert.throws(() => ledger.fail({
    approvalId, executionId: "execution-final", failure: { reason: "replay" }
  }), /matching consumed execution/);
  ledger.close();
});

test("consumed approval remains non-replayable after process restart", async t => {
  const path = await fixture(t);
  const ledger = await createLedger(path);
  const approvalId = approved.approvalRecord.approvalId;
  ledger.consume({ approvalId, task, plan, executionId: "execution-restart", now: "2026-12-10T10:02:00.000Z" });
  ledger.close();
  const reopened = await new SqliteExecutionApprovalLedger({ filePath: path }).open();
  assert.equal(reopened.get(approvalId).state, "consumed");
  assert.throws(() => reopened.consume({
    approvalId, task, plan, executionId: "execution-after-restart", now: "2026-12-10T10:03:00.000Z"
  }), /already been consumed/);
  reopened.close();
});

test("rejects rejected approvals, duplicate IDs and invalid execution IDs", async t => {
  const path = await fixture(t);
  const ledger = await new SqliteExecutionApprovalLedger({ filePath: path }).open();
  const rejected = reviewPlanExecution({
    task, plan, review: {
      decision: "reject", reviewerId: "reviewer-1", reviewedAt, expiresAt, binding,
      approvedStepIds: ["step-1"], allowedActionIds: ["synthetic.prepare"]
    }
  });
  assert.throws(() => ledger.create({ approvalRecord: rejected.approvalRecord, reviewerIdentity: identity, createdAt: reviewedAt }), /approved_for_execution/);
  ledger.create({ approvalRecord: approved.approvalRecord, reviewerIdentity: identity, createdAt: reviewedAt });
  assert.throws(() => ledger.create({ approvalRecord: approved.approvalRecord, reviewerIdentity: identity, createdAt: reviewedAt }), /UNIQUE constraint/);
  assert.throws(() => ledger.consume({
    approvalId: approved.approvalRecord.approvalId, task, plan, executionId: " ",
    now: "2026-12-10T10:02:00.000Z"
  }), /executionId/);
  ledger.close();
});


test("durable handoff consumes before executing and records the matching outcome", async t => {
  const path = await fixture(t);
  const ledger = await new SqliteExecutionApprovalLedger({ filePath: path }).open();
  ledger.create({ approvalRecord: approved.approvalRecord, reviewerIdentity: identity, createdAt: reviewedAt });
  const calls = [];
  const registry = createActionRegistry([{
    actionId: "synthetic.prepare", risk: "low",
    execute: async () => { calls.push("executed"); return { persisted: true }; }
  }]);
  const result = await executeDurablyApprovedPlan({
    ledger, approvalId: approved.approvalRecord.approvalId, executionId: "durable-execution-1",
    task, plan, registry, now: "2026-12-10T10:02:00.000Z"
  });
  assert.deepEqual(calls, ["executed"]);
  assert.equal(result.status, "execution_completed");
  assert.equal(result.durableApprovalState, "completed");
  const stored = ledger.get(approved.approvalRecord.approvalId);
  assert.equal(stored.state, "completed");
  assert.equal(stored.executionId, "durable-execution-1");
  assert.equal(stored.executionResult.status, "execution_completed");
  assert.equal(stored.finalizedAt, "2026-12-10T10:02:00.000Z");
  await assert.rejects(() => executeDurablyApprovedPlan({
    ledger, approvalId: approved.approvalRecord.approvalId, executionId: "durable-replay",
    task, plan, registry, now: "2026-12-10T10:03:00.000Z"
  }), /already been consumed/);
  assert.deepEqual(calls, ["executed"]);
  ledger.close();
});

test("durable handoff records executor failure and never releases the approval", async t => {
  const ledger = await new SqliteExecutionApprovalLedger({ filePath: await fixture(t) }).open();
  ledger.create({ approvalRecord: approved.approvalRecord, reviewerIdentity: identity, createdAt: reviewedAt });
  const registry = createActionRegistry([{
    actionId: "synthetic.prepare", risk: "low",
    execute: async () => { throw new Error("synthetic adapter failure"); }
  }]);
  const result = await executeDurablyApprovedPlan({
    ledger, approvalId: approved.approvalRecord.approvalId, executionId: "durable-failure",
    task, plan, registry, now: "2026-12-10T10:02:00.000Z"
  });
  assert.equal(result.status, "execution_stopped");
  assert.equal(result.durableApprovalState, "failed");
  const stored = ledger.get(approved.approvalRecord.approvalId);
  assert.equal(stored.state, "failed");
  assert.equal(stored.failure.name, "ExecutionStopped");
  assert.equal(stored.failure.execution.execution.stopReason, "action-failed");
  assert.throws(() => ledger.consume({
    approvalId: approved.approvalRecord.approvalId, task, plan,
    executionId: "after-failure-replay", now: "2026-12-10T10:03:00.000Z"
  }), /already been consumed/);
  ledger.close();
});
