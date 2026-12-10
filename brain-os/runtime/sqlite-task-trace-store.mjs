import { createRequire } from "node:module";
const require = createRequire(new URL("../../e0041p/package.json", import.meta.url));
const Database = require("better-sqlite3");
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { enableWalMode } from "./sqlite-wal.mjs";
import { derivePlanId } from "./observation-reconciler.mjs";
import { createExecutionApprovalBinding } from "./execution-authorization.mjs";

function nonEmpty(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " must be a non-empty string");
  return value.trim();
}

function timestamp(value, label) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    throw new TypeError(label + " must be a valid timestamp");
  }
  return new Date(value).toISOString();
}

/** Append-only SQLite persistence for complete task execution and observation traces. */
export class SqliteTaskTraceStore {
  #filePath;
  #busyTimeoutMs;
  #db = null;

  constructor({ filePath, busyTimeoutMs = 5000 } = {}) {
    this.#filePath = nonEmpty(filePath, "filePath");
    if (!Number.isInteger(busyTimeoutMs) || busyTimeoutMs < 0 || busyTimeoutMs > 30000) {
      throw new RangeError("busyTimeoutMs must be between 0 and 30000");
    }
    this.#busyTimeoutMs = busyTimeoutMs;
  }

  async open() {
    if (this.#db) return this;
    await mkdir(dirname(this.#filePath), { recursive: true });
    const db = new Database(this.#filePath);
    try {
      db.pragma("busy_timeout = " + this.#busyTimeoutMs);
      await enableWalMode(db, { busyTimeoutMs: this.#busyTimeoutMs });
      db.pragma("synchronous = FULL");
      db.exec(`
        CREATE TABLE IF NOT EXISTS task_execution_traces (
          execution_id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL,
          plan_id TEXT NOT NULL,
          attempt_id TEXT NOT NULL,
          completion_status TEXT NOT NULL,
          recorded_at TEXT NOT NULL,
          trace_json TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS task_execution_traces_by_task
          ON task_execution_traces(task_id, recorded_at);
        CREATE TRIGGER IF NOT EXISTS task_execution_traces_no_update
          BEFORE UPDATE ON task_execution_traces
          BEGIN SELECT RAISE(ABORT, 'task execution traces are immutable'); END;
        CREATE TRIGGER IF NOT EXISTS task_execution_traces_no_delete
          BEFORE DELETE ON task_execution_traces
          BEGIN SELECT RAISE(ABORT, 'task execution traces are immutable'); END;
      `);
      const check = db.pragma("quick_check");
      if (check.length !== 1 || check[0]?.quick_check !== "ok") {
        throw new Error("task trace store integrity check failed");
      }
      this.#db = db;
      return this;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  append(trace) {
    this.#assertOpen();
    if (!trace || typeof trace !== "object" || Array.isArray(trace) ||
        trace.schemaVersion !== 1 || !trace.task || !trace.plan ||
        trace.plan.taskId !== trace.task.id || trace.planId !== derivePlanId(trace.plan) ||
        trace.planId !== trace.reconciliation?.planId ||
        trace.reconciliation?.taskId !== trace.task.id ||
        trace.execution?.taskId !== trace.task.id ||
        trace.approval?.approvalId !== trace.approvalLedgerRecord?.approvalId ||
        trace.approvalLedgerRecord?.executionId !== trace.executionId ||
        !["completed", "failed"].includes(trace.approvalLedgerRecord?.state) ||
        !trace.reconciliation?.completion || typeof trace.reconciliation.completion.status !== "string") {
      throw new Error("a complete version 1 reconciled task trace with matching approval and execution lineage is required");
    }
    const binding = createExecutionApprovalBinding({ task: trace.task, plan: trace.plan });
    const ledgerRecord = trace.approvalLedgerRecord;
    const ledgerApproval = ledgerRecord?.approvalRecord;
    const executionCompleted = trace.execution?.status === "execution_completed";
    const executionStopped = trace.execution?.status === "execution_stopped";
    const lineageMatches =
      trace.execution?.approvalId === trace.approval?.approvalId &&
      trace.execution?.execution?.taskId === trace.task.id &&
      trace.approval?.taskId === trace.task.id &&
      trace.approval?.binding?.taskDigest === binding.taskDigest &&
      trace.approval?.binding?.planDigest === binding.planDigest &&
      ledgerRecord?.taskId === trace.task.id &&
      ledgerRecord?.taskDigest === binding.taskDigest &&
      ledgerRecord?.planDigest === binding.planDigest &&
      ledgerApproval?.approvalId === trace.approval?.approvalId &&
      ledgerApproval?.binding?.taskDigest === binding.taskDigest &&
      ledgerApproval?.binding?.planDigest === binding.planDigest &&
      ((executionCompleted && ledgerRecord?.state === "completed") ||
       (executionStopped && ledgerRecord?.state === "failed"));
    if (!lineageMatches ||
        (trace.reconciliation.completion.verified === true && !executionCompleted)) {
      throw new Error("task trace approval, execution and reconciliation outcomes do not match");
    }

    const executionId = nonEmpty(trace.executionId, "executionId");
    const taskId = nonEmpty(trace.task.id, "task.id");
    const planId = nonEmpty(trace.planId, "planId");
    const attemptId = nonEmpty(trace.attemptId, "attemptId");
    const recordedAt = timestamp(trace.recordedAt, "recordedAt");
    let json;
    try { json = JSON.stringify(trace); }
    catch { throw new TypeError("task trace must be JSON serializable"); }
    if (!json || Buffer.byteLength(json, "utf8") > 2 * 1024 * 1024) {
      throw new RangeError("task trace must be non-empty and no larger than 2 MiB");
    }
    const completionStatus = nonEmpty(trace.reconciliation.completion.status, "completion status");
    this.#db.prepare(`
      INSERT INTO task_execution_traces(
        execution_id,task_id,plan_id,attempt_id,completion_status,recorded_at,trace_json
      ) VALUES(?,?,?,?,?,?,?)
    `).run(executionId, taskId, planId, attemptId, completionStatus, recordedAt, json);
    return Object.freeze({ executionId, taskId, planId, attemptId, completionStatus, recordedAt });
  }

  get(executionId) {
    this.#assertOpen();
    const row = this.#db.prepare("SELECT trace_json FROM task_execution_traces WHERE execution_id=?")
      .get(nonEmpty(executionId, "executionId"));
    return row ? JSON.parse(row.trace_json) : null;
  }

  listByTask(taskId) {
    this.#assertOpen();
    return this.#db.prepare(`
      SELECT execution_id,plan_id,attempt_id,completion_status,recorded_at
      FROM task_execution_traces WHERE task_id=? ORDER BY recorded_at,execution_id
    `).all(nonEmpty(taskId, "taskId")).map(row => Object.freeze({
      executionId: row.execution_id,
      planId: row.plan_id,
      attemptId: row.attempt_id,
      completionStatus: row.completion_status,
      recordedAt: row.recorded_at
    }));
  }

  close() {
    this.#assertOpen();
    this.#db.close();
    this.#db = null;
  }

  #assertOpen() {
    if (!this.#db) throw new Error("task trace store is not open");
  }
}
