import { createRequire } from "node:module";
const require = createRequire(new URL("../../e0041p/package.json", import.meta.url));
const Database = require("better-sqlite3");
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { enableWalMode } from "./sqlite-wal.mjs";
import { createExecutionApprovalBinding, executeApprovedPlan } from "./execution-authorization.mjs";

const MAX_APPROVAL_WINDOW_MS = 15 * 60 * 1000;
const STATES = new Set(["pending", "consumed", "completed", "failed"]);

function nonEmpty(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " must be a non-empty string");
  return value.trim();
}
function iso(value, label) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new TypeError(label + " must be a valid timestamp");
  return new Date(ms).toISOString();
}
function decode(row) {
  if (!row) return null;
  return {
    approvalId: row.approval_id,
    taskId: row.task_id,
    taskDigest: row.task_digest,
    planDigest: row.plan_digest,
    reviewerIdentity: JSON.parse(row.reviewer_identity_json),
    state: row.state,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    expiresAt: row.expires_at,
    consumedAt: row.consumed_at,
    executionId: row.execution_id,
    executionResult: row.execution_result_json ? JSON.parse(row.execution_result_json) : null,
    failure: row.failure_json ? JSON.parse(row.failure_json) : null,
    finalizedAt: row.finalized_at,
    approvalRecord: JSON.parse(row.approval_record_json)
  };
}

/**
 * SQLite-backed, restart-safe, one-use approval ledger.
 * Authentication is deliberately external: reviewerIdentity must be a host-verified attestation.
 * Consumption commits before execution, so a crash cannot make an approval replayable.
 */
export class SqliteExecutionApprovalLedger {
  #filePath;
  #busyTimeoutMs;
  #verifyReviewerAttestation;
  #db = null;
  #closed = true;

  constructor({ filePath, busyTimeoutMs = 5000, verifyReviewerAttestation } = {}) {
    this.#filePath = nonEmpty(filePath, "filePath");
    if (!Number.isInteger(busyTimeoutMs) || busyTimeoutMs < 0 || busyTimeoutMs > 30000) {
      throw new RangeError("busyTimeoutMs must be between 0 and 30000");
    }
    if (typeof verifyReviewerAttestation !== "function") throw new TypeError("a host reviewer-attestation verifier is required");
    this.#busyTimeoutMs = busyTimeoutMs;
    this.#verifyReviewerAttestation = verifyReviewerAttestation;
  }

  async open() {
    if (!this.#closed && this.#db) return this;
    await mkdir(dirname(this.#filePath), { recursive: true });
    const db = new Database(this.#filePath);
    try {
      db.pragma("busy_timeout = " + this.#busyTimeoutMs);
      await enableWalMode(db, { busyTimeoutMs: this.#busyTimeoutMs });
      db.pragma("synchronous = FULL");
      db.pragma("foreign_keys = ON");
      db.exec(`
        CREATE TABLE IF NOT EXISTS execution_approval_ledger (
          approval_id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL,
          task_digest TEXT NOT NULL,
          plan_digest TEXT NOT NULL,
          reviewer_identity_json TEXT NOT NULL,
          state TEXT NOT NULL CHECK(state IN ('pending','consumed','completed','failed')),
          created_at TEXT NOT NULL,
          reviewed_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          consumed_at TEXT,
          execution_id TEXT UNIQUE,
          execution_result_json TEXT,
          failure_json TEXT,
          finalized_at TEXT,
          approval_record_json TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS execution_approval_state_expiry
          ON execution_approval_ledger(state, expires_at);
      `);
      const check = db.pragma("quick_check");
      if (check[0]?.quick_check !== "ok") throw new Error("execution approval ledger integrity check failed");
      this.#db = db;
      this.#closed = false;
      return this;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  create({ approvalRecord, reviewerAttestation, createdAt = new Date().toISOString() } = {}) {
    this.#assertOpen();
    if (!approvalRecord || typeof approvalRecord !== "object" ||
        approvalRecord.status !== "approved_for_execution" ||
        approvalRecord.decision !== "approve" ||
        typeof approvalRecord.approvalId !== "string" || !approvalRecord.approvalId.trim() ||
        typeof approvalRecord.taskId !== "string" || !approvalRecord.taskId.trim() ||
        !approvalRecord.binding || typeof approvalRecord.binding.taskDigest !== "string" ||
        typeof approvalRecord.binding.planDigest !== "string" ||
        !Array.isArray(approvalRecord.approvedStepIds) || !approvalRecord.approvedStepIds.length ||
        !Array.isArray(approvalRecord.allowedActionIds) || !approvalRecord.allowedActionIds.length) {
      throw new Error("only a complete approved_for_execution record can enter the ledger");
    }
    const reviewerIssuer = nonEmpty(approvalRecord.reviewerIssuer, "approvalRecord.reviewerIssuer");
    const reviewerIdentity = this.#verifyReviewerAttestation(reviewerAttestation, {
      approvalId: approvalRecord.approvalId,
      reviewerId: approvalRecord.reviewerId,
      reviewerIssuer,
      taskDigest: approvalRecord.binding.taskDigest,
      planDigest: approvalRecord.binding.planDigest,
      decision: approvalRecord.decision,
      reviewedAt: approvalRecord.reviewedAt,
      expiresAt: approvalRecord.expiresAt
    });
    if (!reviewerIdentity || typeof reviewerIdentity !== "object" || Array.isArray(reviewerIdentity) ||
        typeof reviewerIdentity.principalId !== "string" || !reviewerIdentity.principalId.trim() ||
        typeof reviewerIdentity.issuer !== "string" || !reviewerIdentity.issuer.trim() ||
        typeof reviewerIdentity.authMethod !== "string" || !reviewerIdentity.authMethod.trim() ||
        typeof reviewerIdentity.authenticatedAt !== "string" ||
        typeof reviewerIdentity.assertionId !== "string" || !reviewerIdentity.assertionId.trim()) {
      throw new Error("host reviewer-attestation verification failed");
    }
    const created = iso(createdAt, "createdAt");
    const reviewed = iso(approvalRecord.reviewedAt, "reviewedAt");
    const expires = iso(approvalRecord.expiresAt, "expiresAt");
    const reviewedMs = Date.parse(reviewed), expiresMs = Date.parse(expires);
    if (Date.parse(created) < reviewedMs || expiresMs <= reviewedMs ||
        expiresMs - reviewedMs > MAX_APPROVAL_WINDOW_MS) {
      throw new Error("approval timestamps or 15-minute validity window are invalid");
    }
    if (reviewerIdentity.principalId.trim() !== approvalRecord.reviewerId || reviewerIdentity.issuer.trim() !== reviewerIssuer) {
      throw new Error("authenticated reviewer does not match the approval reviewer");
    }
    const record = structuredClone(approvalRecord);
    const identity = {
      principalId: reviewerIdentity.principalId.trim(),
      issuer: reviewerIdentity.issuer.trim(),
      authMethod: reviewerIdentity.authMethod.trim(),
      authenticatedAt: iso(reviewerIdentity.authenticatedAt, "authenticatedAt"),
      assertionId: reviewerIdentity.assertionId.trim()
    };
    this.#db.prepare(`
      INSERT INTO execution_approval_ledger(
        approval_id,task_id,task_digest,plan_digest,reviewer_identity_json,state,
        created_at,reviewed_at,expires_at,approval_record_json
      ) VALUES(?,?,?,?,?,'pending',?,?,?,?)
    `).run(record.approvalId, record.taskId, record.binding.taskDigest, record.binding.planDigest,
      JSON.stringify(identity), created, reviewed, expires, JSON.stringify(record));
    return this.get(record.approvalId);
  }

  /** Atomically consumes an approval. Exactly one concurrent caller can succeed. */
  consume({ approvalId, task, plan, now = new Date().toISOString(), executionId } = {}) {
    this.#assertOpen();
    const id = nonEmpty(approvalId, "approvalId");
    const runId = nonEmpty(executionId, "executionId");
    const currentTime = iso(now, "now");
    const binding = createExecutionApprovalBinding({ task, plan });
    const transaction = this.#db.transaction(() => {
      const row = this.#db.prepare("SELECT * FROM execution_approval_ledger WHERE approval_id=?").get(id);
      if (!row) throw new Error("execution approval not found");
      if (row.state !== "pending") throw new Error("execution approval has already been consumed or is not pending");
      if (row.task_id !== binding.taskId || row.task_digest !== binding.taskDigest ||
          row.plan_digest !== binding.planDigest) throw new Error("execution approval task or plan binding is stale");
      if (Date.parse(currentTime) < Date.parse(row.reviewed_at) ||
          Date.parse(currentTime) > Date.parse(row.expires_at)) throw new Error("execution approval is expired or not yet valid");
      const record = JSON.parse(row.approval_record_json);
      const stepIds = plan.actions.map(step => step.stepId);
      const actionIds = [...new Set(plan.actions.map(step => step.actionId))].sort();
      if (record.status !== "approved_for_execution" || record.decision !== "approve" ||
          record.approvedStepIds.length !== stepIds.length ||
          !stepIds.every(stepId => record.approvedStepIds.includes(stepId)) ||
          record.allowedActionIds.length !== actionIds.length ||
          !actionIds.every(actionId => record.allowedActionIds.includes(actionId))) {
        throw new Error("execution approval scope does not match the exact plan");
      }
      const result = this.#db.prepare(`
        UPDATE execution_approval_ledger
        SET state='consumed', consumed_at=?, execution_id=?
        WHERE approval_id=? AND state='pending'
      `).run(currentTime, runId, id);
      if (result.changes !== 1) throw new Error("execution approval was consumed concurrently");
      return decode(this.#db.prepare("SELECT * FROM execution_approval_ledger WHERE approval_id=?").get(id));
    });
    return transaction.immediate();
  }

  complete({ approvalId, executionId, result, completedAt = new Date().toISOString() } = {}) {
    return this.#finish({ approvalId, executionId, payload: result, at: completedAt, state: "completed" });
  }
  fail({ approvalId, executionId, failure, failedAt = new Date().toISOString() } = {}) {
    return this.#finish({ approvalId, executionId, payload: failure, at: failedAt, state: "failed" });
  }
  #finish({ approvalId, executionId, payload, at, state }) {
    this.#assertOpen();
    const id = nonEmpty(approvalId, "approvalId"), runId = nonEmpty(executionId, "executionId");
    const when = iso(at, "completion timestamp");
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new TypeError("execution outcome must be an object");
    const result = this.#db.prepare(`
      UPDATE execution_approval_ledger
      SET state=?, execution_result_json=?, failure_json=?, finalized_at=?
      WHERE approval_id=? AND execution_id=? AND state='consumed'
    `).run(state, state === "completed" ? JSON.stringify(payload) : null,
      state === "failed" ? JSON.stringify(payload) : null, when, id, runId);
    if (result.changes !== 1) throw new Error("only the matching consumed execution can be finalized once");
    return this.get(id);
  }

  get(approvalId) {
    this.#assertOpen();
    return decode(this.#db.prepare("SELECT * FROM execution_approval_ledger WHERE approval_id=?")
      .get(nonEmpty(approvalId, "approvalId")));
  }

  close() {
    this.#assertOpen();
    this.#db.close();
    this.#db = null;
    this.#closed = true;
  }

  #assertOpen() {
    if (this.#closed || !this.#db) throw new Error("execution approval ledger is not open");
  }
}


/**
 * Mandatory durable handoff: consume first, then execute, then persist the outcome.
 * Callers should use this instead of invoking executeApprovedPlan directly for ledger-backed approvals.
 */
export async function executeDurablyApprovedPlan({
  ledger, approvalId, executionId, task, plan, registry, policy = {},
  now = new Date().toISOString()
} = {}) {
  if (!(ledger instanceof SqliteExecutionApprovalLedger)) {
    throw new TypeError("an open SqliteExecutionApprovalLedger is required");
  }
  const consumed = ledger.consume({ approvalId, executionId, task, plan, now });
  const approvalResult = {
    status: "approved_for_execution",
    executionAuthorized: true,
    replanningAuthorized: false,
    approvalRecord: consumed.approvalRecord
  };
  try {
    const execution = await executeApprovedPlan({
      task, plan, approvalResult, registry, policy, now
    });
    if (execution.status !== "execution_completed") {
      const finalized = ledger.fail({
        approvalId, executionId,
        failure: {
          name: "ExecutionStopped",
          message: "bounded executor did not complete the approved plan",
          execution
        },
        failedAt: now
      });
      return Object.freeze({ ...execution, durableApprovalState: finalized.state });
    }
    const finalized = ledger.complete({
      approvalId, executionId, result: execution, completedAt: now
    });
    return Object.freeze({ ...execution, durableApprovalState: finalized.state });
  } catch (error) {
    try {
      ledger.fail({
        approvalId, executionId,
        failure: { name: error?.name ?? "Error", message: error?.message ?? String(error) },
        failedAt: now
      });
    } catch (finalizationError) {
      throw new AggregateError([error, finalizationError],
        "execution failed and the durable approval failure record could not be finalized");
    }
    throw error;
  }
}
