import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../e0041p/package.json", import.meta.url));
const Database = require("better-sqlite3");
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
  a.close();
  const lock = new Database(path);
  lock.pragma("busy_timeout = 5000");
  lock.exec("BEGIN IMMEDIATE");
  const moduleUrl = new URL("./sqlite-execution-approval-ledger.mjs", import.meta.url).href;
  const workerSource = `
    const { parentPort, workerData } = require("node:worker_threads");
    (async () => {
      const { SqliteExecutionApprovalLedger } = await import(workerData.moduleUrl);
      const ledger = await new SqliteExecutionApprovalLedger({
        filePath: workerData.filePath, busyTimeoutMs: 5000,
        verifyReviewerAttestation: () => workerData.identity
      }).open();
      parentPort.postMessage({ ready: true });
      await new Promise(resolve => parentPort.once("message", resolve));
      parentPort.postMessage({ attempting: true });
      try {
        ledger.consume({ approvalId: workerData.approvalId, task: workerData.task, plan: workerData.plan,
          executionId: workerData.executionId, now: "2026-12-10T10:02:00.000Z" });
        parentPort.postMessage({ result: "committed" });
      } catch (error) {
        parentPort.postMessage({ result: "rejected", code: error.code ?? null, message: error.message });
      } finally { ledger.close(); }
    })().catch(error => parentPort.postMessage({ fatal: error.message }));
  `;
  const makeWorker = executionId => new Worker(workerSource, { eval: true, workerData: {
    filePath: path, moduleUrl, approvalId: approved.approvalRecord.approvalId,
    task, plan, identity: verifiedIdentity, executionId
  }});
  const workers = [makeWorker("concurrent-a"), makeWorker("concurrent-b")];
  t.after(async () => { lock.close(); await Promise.all(workers.map(worker => worker.terminate())); });
  const waitMessage = (worker, predicate) => new Promise((resolve, reject) => {
    const handler = message => {
      if (predicate(message)) { worker.off("message", handler); resolve(message); }
      else if (message.fatal) { worker.off("message", handler); reject(new Error(message.fatal)); }
    };
    worker.on("message", handler);
    worker.once("error", reject);
  });
  await Promise.all(workers.map(worker => waitMessage(worker, message => message.ready === true)));
  const attempts = workers.map(worker => waitMessage(worker, message => message.attempting === true));
  const resultsPromise = Promise.all(workers.map(worker => waitMessage(worker, message => Boolean(message.result))));
  for (const worker of workers) worker.postMessage({ go: true });
  await Promise.all(attempts);
  lock.exec("COMMIT");
  const outcomes = await resultsPromise;
  assert.equal(outcomes.filter(item => item.result === "committed").length, 1);
  assert.equal(outcomes.filter(item => item.result === "rejected").length, 1);
  assert.ok(outcomes.every(item => item.code !== "SQLITE_BUSY"));
  assert.match(outcomes.find(item => item.result === "rejected").message, /already been consumed/);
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
  }), /host reviewer-attestation verification failed/);
  ledger.close();
  const mismatched = await new SqliteExecutionApprovalLedger({
    filePath: await fixture(t),
    verifyReviewerAttestation: () => ({ ...verifiedIdentity, principalId: "someone-else" })
  }).open();
  assert.throws(() => mismatched.create({
    approvalRecord: approved.approvalRecord, reviewerAttestation: attestation, createdAt: reviewedAt
  }), /does not match/);
  mismatched.close();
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
  const reopened = await new SqliteExecutionApprovalLedger({ filePath: path, verifyReviewerAttestation }).open();
  assert.equal(reopened.get(approvalId).state, "consumed");
  assert.throws(() => reopened.consume({
    approvalId, task, plan, executionId: "execution-after-restart", now: "2026-12-10T10:03:00.000Z"
  }), /already been consumed/);
  reopened.close();
});

test("rejects rejected approvals, duplicate IDs and invalid execution IDs", async t => {
  const path = await fixture(t);
  const ledger = await new SqliteExecutionApprovalLedger({ filePath: path, verifyReviewerAttestation }).open();
  const rejected = reviewPlanExecution({
    task, plan, review: {
      decision: "reject", reviewerId: "reviewer-1", reviewedAt, expiresAt, binding,
      approvedStepIds: ["step-1"], allowedActionIds: ["synthetic.prepare"]
    }
  });
  assert.throws(() => ledger.create({ approvalRecord: rejected.approvalRecord, reviewerAttestation: attestation, createdAt: reviewedAt }), /approved_for_execution/);
  ledger.create({ approvalRecord: approved.approvalRecord, reviewerAttestation: attestation, createdAt: reviewedAt });
  assert.throws(() => ledger.create({ approvalRecord: approved.approvalRecord, reviewerAttestation: attestation, createdAt: reviewedAt }), /UNIQUE constraint/);
  assert.throws(() => ledger.consume({
    approvalId: approved.approvalRecord.approvalId, task, plan, executionId: " ",
    now: "2026-12-10T10:02:00.000Z"
  }), /executionId/);
  ledger.close();
});


test("durable handoff consumes before executing and records the matching outcome", async t => {
  const path = await fixture(t);
  const ledger = await new SqliteExecutionApprovalLedger({ filePath: path, verifyReviewerAttestation }).open();
  ledger.create({ approvalRecord: approved.approvalRecord, reviewerAttestation: attestation, createdAt: reviewedAt });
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
  const ledger = await new SqliteExecutionApprovalLedger({ filePath: await fixture(t), verifyReviewerAttestation }).open();
  ledger.create({ approvalRecord: approved.approvalRecord, reviewerAttestation: attestation, createdAt: reviewedAt });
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


test("two independent Node processes initialize the approval ledger WAL concurrently", async t => {
  const path = await fixture(t);
  const moduleUrl = new URL("./sqlite-execution-approval-ledger.mjs", import.meta.url).href;
  const code = `import { SqliteExecutionApprovalLedger } from ${JSON.stringify(moduleUrl)};
const ledger = await new SqliteExecutionApprovalLedger({
  filePath: process.argv[1], busyTimeoutMs: 10000,
  verifyReviewerAttestation: () => ({principalId:"worker",issuer:"test-host",authMethod:"test",authenticatedAt:"2026-12-10T10:00:00.000Z",assertionId:"worker"})
}).open();
ledger.close();`;
  const run = tag => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", code, path, tag], { stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", code => code === 0 ? resolve() : reject(new Error("ledger opener " + tag + " failed: " + code)));
  });
  await Promise.all([run("A"), run("B")]);
  const db = new Database(path);
  assert.equal(db.pragma("journal_mode", { simple: true }), "wal");
  assert.equal(db.pragma("quick_check")[0].quick_check, "ok");
  db.close();
});
