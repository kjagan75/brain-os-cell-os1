import { createRequire } from "node:module";
const require = createRequire(new URL("../../e0041p/package.json", import.meta.url));
const Database = require("better-sqlite3");
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { enableWalMode } from "./sqlite-wal.mjs";

function nonEmpty(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " must be a non-empty string");
  return value.trim();
}
function timestamp(value, label) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new TypeError(label + " must be a valid timestamp");
  return new Date(ms).toISOString();
}
function decode(row) {
  return {
    eventId: row.event_id,
    approvalId: row.approval_id,
    executionId: row.execution_id,
    decision: row.decision,
    reviewerIdentity: JSON.parse(row.reviewer_identity_json),
    evidenceRefs: JSON.parse(row.evidence_refs_json),
    reason: row.reason,
    recordedAt: row.recorded_at
  };
}
function validateIdentity(identity) {
  if (!identity ||
      typeof identity.principalId !== "string" || !identity.principalId.trim() ||
      typeof identity.issuer !== "string" || !identity.issuer.trim() ||
      typeof identity.authMethod !== "string" || !identity.authMethod.trim() ||
      typeof identity.assertionId !== "string" || !identity.assertionId.trim()) {
    throw new Error("a host-verified reconciliation reviewer identity is required");
  }
  return {
    principalId: identity.principalId.trim(),
    issuer: identity.issuer.trim(),
    authMethod: identity.authMethod.trim(),
    assertionId: identity.assertionId.trim(),
    authenticatedAt: timestamp(identity.authenticatedAt, "authenticatedAt")
  };
}

/**
 * Append-only reconciliation journal for executions left in the durable approval
 * ledger's consumed state. It records observations; it never retries or executes.
 *
 * The host must call reconciliation only after it has established exclusive
 * ownership of the execution ledger. The journal cannot determine whether an
 * external side effect occurred merely from a process crash.
 */
export class SqliteExecutionReconciliationJournal {
  #filePath;
  #busyTimeoutMs;
  #verifyReviewerAttestation;
  #verifyEvidenceReference;
  #db = null;

  constructor({ filePath, busyTimeoutMs = 5000, verifyReviewerAttestation, verifyEvidenceReference } = {}) {
    this.#filePath = nonEmpty(filePath, "filePath");
    if (!Number.isInteger(busyTimeoutMs) || busyTimeoutMs < 0 || busyTimeoutMs > 30000) {
      throw new RangeError("busyTimeoutMs must be between 0 and 30000");
    }
    if (typeof verifyReviewerAttestation !== "function") throw new TypeError("a host reviewer-attestation verifier is required");
    if (typeof verifyEvidenceReference !== "function") throw new TypeError("a host evidence-reference verifier is required");
    this.#busyTimeoutMs = busyTimeoutMs;
    this.#verifyReviewerAttestation = verifyReviewerAttestation;
    this.#verifyEvidenceReference = verifyEvidenceReference;
  }

  async open() {
    if (this.#db) return this;
    await mkdir(dirname(this.#filePath), { recursive: true });
    const db = new Database(this.#filePath);
    try {
      db.pragma("busy_timeout = " + this.#busyTimeoutMs);
      await enableWalMode(db, { busyTimeoutMs: this.#busyTimeoutMs });
      db.pragma("synchronous = FULL");
      db.pragma("foreign_keys = ON");
      db.exec(`
        CREATE TABLE IF NOT EXISTS execution_reconciliation_events (
          event_id TEXT PRIMARY KEY,
          approval_id TEXT NOT NULL,
          execution_id TEXT NOT NULL,
          decision TEXT NOT NULL CHECK(decision IN ('unknown','confirmed_completed','confirmed_failed')),
          reviewer_identity_json TEXT NOT NULL,
          evidence_refs_json TEXT NOT NULL,
          reason TEXT NOT NULL,
          recorded_at TEXT NOT NULL,
          FOREIGN KEY(approval_id) REFERENCES execution_approval_ledger(approval_id)
        );
        CREATE INDEX IF NOT EXISTS execution_reconciliation_by_execution
          ON execution_reconciliation_events(execution_id, recorded_at);
        CREATE TRIGGER IF NOT EXISTS execution_reconciliation_no_update
          BEFORE UPDATE ON execution_reconciliation_events
          BEGIN SELECT RAISE(ABORT, 'reconciliation events are immutable'); END;
        CREATE TRIGGER IF NOT EXISTS execution_reconciliation_no_delete
          BEFORE DELETE ON execution_reconciliation_events
          BEGIN SELECT RAISE(ABORT, 'reconciliation events are immutable'); END;
      `);
      this.#db = db;
      return this;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  listUnreconciled() {
    this.#assertOpen();
    const rows = this.#db.prepare(`
      SELECT a.*,
        (SELECT r.decision FROM execution_reconciliation_events r
         WHERE r.execution_id=a.execution_id
         ORDER BY r.rowid DESC LIMIT 1) AS latest_decision
      FROM execution_approval_ledger a
      WHERE a.state='consumed'
        AND NOT EXISTS (
          SELECT 1 FROM execution_reconciliation_events f
          WHERE f.execution_id=a.execution_id
            AND f.decision IN ('confirmed_completed','confirmed_failed')
        )
      ORDER BY a.consumed_at, a.execution_id
    `).all();
    return rows.map(row => Object.freeze({
      approvalId: row.approval_id,
      executionId: row.execution_id,
      taskId: row.task_id,
      taskDigest: row.task_digest,
      planDigest: row.plan_digest,
      consumedAt: row.consumed_at,
      approvalRecord: JSON.parse(row.approval_record_json),
      reconciliationStatus: row.latest_decision === "unknown" ? "outcome_unknown" : "needs_reconciliation"
    }));
  }

  recordDecision({
    eventId, approvalId, executionId, decision, reviewerAttestation,
    evidenceRefs = [], reason, recordedAt = new Date().toISOString()
  } = {}) {
    this.#assertOpen();
    const id = nonEmpty(eventId, "eventId");
    const approval = nonEmpty(approvalId, "approvalId");
    const execution = nonEmpty(executionId, "executionId");
    if (!["unknown", "confirmed_completed", "confirmed_failed"].includes(decision)) {
      throw new Error("decision must be unknown, confirmed_completed or confirmed_failed");
    }
    if (!Array.isArray(evidenceRefs) || evidenceRefs.some(ref => typeof ref !== "string" || !ref.trim())) {
      throw new TypeError("evidenceRefs must be an array of non-empty strings");
    }
    const refs = [...new Set(evidenceRefs.map(ref => ref.trim()))].sort();
    const why = nonEmpty(reason, "reason");
    const when = timestamp(recordedAt, "recordedAt");
    if (decision !== "unknown" && refs.length === 0) {
      throw new Error("a confirmed outcome requires at least one evidence reference");
    }
    if (decision !== "unknown") {
      for (const ref of refs) {
        const verified = this.#verifyEvidenceReference(ref, { approvalId: approval, executionId: execution, decision, recordedAt: when });
        if (!verified || verified.verified !== true || verified.reference !== ref || verified.approvalId !== approval || verified.executionId !== execution || verified.decision !== decision) {
          throw new Error("evidence verification failed or evidence binding mismatch: " + ref);
        }
      }
    }
    const verifiedIdentity = this.#verifyReviewerAttestation(reviewerAttestation, { approvalId: approval, executionId: execution, decision, recordedAt: when });
    const identity = validateIdentity(verifiedIdentity);
    if (Date.parse(identity.authenticatedAt) > Date.parse(when)) {
      throw new Error("reviewer authentication cannot occur after the reconciliation decision");
    }

    const transaction = this.#db.transaction(() => {
      const row = this.#db.prepare(`
        SELECT approval_id, execution_id, state, reviewer_identity_json FROM execution_approval_ledger
        WHERE approval_id=?
      `).get(approval);
      if (!row || row.state !== "consumed" || row.execution_id !== execution) {
        throw new Error("reconciliation must match an existing consumed approval and execution ID");
      }
      const originalReviewer = JSON.parse(row.reviewer_identity_json);
      if (typeof originalReviewer?.principalId !== "string" || !originalReviewer.principalId.trim() || typeof originalReviewer?.issuer !== "string" || !originalReviewer.issuer.trim()) {
        throw new Error("original approval reviewer identity is missing a valid issuer or principalId");
      }
      if (originalReviewer.principalId === identity.principalId && originalReviewer.issuer === identity.issuer) {
        throw new Error("recovery reviewer must differ from the original approval reviewer within the same issuer");
      }
      const latest = this.#db.prepare(`
        SELECT decision, recorded_at FROM execution_reconciliation_events
        WHERE execution_id=? ORDER BY rowid DESC LIMIT 1
      `).get(execution);
      if (latest && Date.parse(when) < Date.parse(latest.recorded_at)) {
        throw new Error("reconciliation event time cannot move backwards");
      }
      if (latest && latest.decision !== "unknown") {
        throw new Error("a confirmed execution outcome is already recorded and cannot be changed");
      }
      if (latest?.decision === "unknown" && decision === "unknown") {
        throw new Error("an unknown outcome is already recorded; provide new evidence or stop");
      }
      this.#db.prepare(`
        INSERT INTO execution_reconciliation_events(
          event_id,approval_id,execution_id,decision,reviewer_identity_json,
          evidence_refs_json,reason,recorded_at
        ) VALUES(?,?,?,?,?,?,?,?)
      `).run(id, approval, execution, decision, JSON.stringify(identity),
        JSON.stringify(refs), why, when);
      return decode(this.#db.prepare(
        "SELECT * FROM execution_reconciliation_events WHERE event_id=?"
      ).get(id));
    });
    return Object.freeze(transaction.immediate());
  }

  getHistory(executionId) {
    this.#assertOpen();
    return this.#db.prepare(`
      SELECT * FROM execution_reconciliation_events
      WHERE execution_id=? ORDER BY rowid
    `).all(nonEmpty(executionId, "executionId")).map(row => Object.freeze(decode(row)));
  }

  close() {
    if (!this.#db) return;
    this.#db.close();
    this.#db = null;
  }

  #assertOpen() {
    if (!this.#db) throw new Error("execution reconciliation journal is not open");
  }
}
