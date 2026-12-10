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
function integrityCheck(db) {
  const quick = db.pragma("quick_check");
  if (quick.length !== 1 || quick[0]?.quick_check !== "ok") {
    throw new Error("execution reconciliation database integrity check failed");
  }
  const foreignKeys = db.pragma("foreign_key_check");
  if (foreignKeys.length) throw new Error("execution reconciliation foreign-key integrity check failed");
}

/**
 * Crash reconciliation for the durable approval ledger.
 *
 * The journal and approval state share one SQLite database. A confirmed decision
 * and its ledger finalization commit in one BEGIN IMMEDIATE transaction. SQLite
 * serializes competing writers; conditional state transitions make a second
 * terminal writer fail closed. This is not a distributed lease and callers must
 * not perform external side effects while reconciling.
 *
 * Reviewer and evidence trust are supplied by synchronous host verifiers. A
 * caller-provided "verified: true" flag is never accepted as proof. Evidence
 * references are not trusted unless the host verifier validates their provenance.
 */
export class SqliteExecutionReconciliationJournal {
  #filePath;
  #busyTimeoutMs;
  #verifyReviewerAttestation;
  #verifyEvidenceReference;
  #db = null;

  constructor({
    filePath, busyTimeoutMs = 5000,
    verifyReviewerAttestation, verifyEvidenceReference
  } = {}) {
    this.#filePath = nonEmpty(filePath, "filePath");
    if (!Number.isInteger(busyTimeoutMs) || busyTimeoutMs < 0 || busyTimeoutMs > 30000) {
      throw new RangeError("busyTimeoutMs must be between 0 and 30000");
    }
    if (typeof verifyReviewerAttestation !== "function") {
      throw new TypeError("a host reviewer-attestation verifier is required");
    }
    if (typeof verifyEvidenceReference !== "function") {
      throw new TypeError("a host evidence-reference verifier is required");
    }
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
      integrityCheck(db);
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
    if (decision !== "unknown" && refs.length === 0) {
      throw new Error("a confirmed outcome requires at least one evidence reference");
    }
    const why = nonEmpty(reason, "reason");
    const when = timestamp(recordedAt, "recordedAt");
    const identity = this.#verifyReviewerAttestation(reviewerAttestation, {
      approvalId: approval, executionId: execution, decision, recordedAt: when
    });
    if (!identity || typeof identity !== "object" || Array.isArray(identity) ||
        typeof identity.principalId !== "string" || !identity.principalId.trim() ||
        typeof identity.issuer !== "string" || !identity.issuer.trim() ||
        typeof identity.assertionId !== "string" || !identity.assertionId.trim() ||
        typeof identity.authenticatedAt !== "string") {
      throw new Error("host reviewer-attestation verification failed");
    }
    const normalizedIdentity = {
      principalId: nonEmpty(identity.principalId, "verified principalId"),
      issuer: nonEmpty(identity.issuer, "verified issuer"),
      assertionId: nonEmpty(identity.assertionId, "verified assertionId"),
      authMethod: typeof identity.authMethod === "string" ? identity.authMethod : "host-verified",
      authenticatedAt: timestamp(identity.authenticatedAt, "verified authenticatedAt")
    };
    if (Date.parse(normalizedIdentity.authenticatedAt) > Date.parse(when)) {
      throw new Error("reviewer authentication cannot occur after the reconciliation decision");
    }
    if (decision !== "unknown") {
      for (const ref of refs) {
        const verified = this.#verifyEvidenceReference(ref, {
          approvalId: approval, executionId: execution, decision, recordedAt: when
        });
        if (!verified || typeof verified !== "object" || verified.verified !== true ||
            verified.reference !== ref || verified.approvalId !== approval ||
            verified.executionId !== execution || verified.decision !== decision) {
          throw new Error("host evidence verification failed or evidence binding mismatch for reference: " + ref);
        }
      }
    }

    // BEGIN IMMEDIATE acquires the SQLite write reservation before reading state.
    // The journal append and authoritative ledger transition are one atomic unit.
    const transaction = this.#db.transaction(() => {
      const row = this.#db.prepare(`
        SELECT approval_id, execution_id, state, reviewer_identity_json FROM execution_approval_ledger
        WHERE approval_id=?
      `).get(approval);
      if (!row || row.state !== "consumed" || row.execution_id !== execution) {
        throw new Error("reconciliation must match an existing consumed approval and execution ID");
      }
      const originalReviewer = JSON.parse(row.reviewer_identity_json);
      // principalId is issuer-scoped, not globally unique. Separation of duties
      // therefore compares the verified identity tuple, not principalId alone.
      const originalIssuer = typeof originalReviewer.issuer === "string" ? originalReviewer.issuer.trim() : "";
      const originalPrincipal = typeof originalReviewer.principalId === "string" ? originalReviewer.principalId.trim() : "";
      if (!originalIssuer || !originalPrincipal) {
        // Legacy/malformed approval identities cannot safely establish separation of duties.
        throw new Error("original approval reviewer identity is missing a valid issuer or principalId");
      }
      if (normalizedIdentity.issuer === originalIssuer && normalizedIdentity.principalId === originalPrincipal) {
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
      `).run(id, approval, execution, decision, JSON.stringify(normalizedIdentity),
        JSON.stringify(refs), why, when);

      if (decision !== "unknown") {
        const auditOutcome = {
          source: "crash_reconciliation",
          reconciliationEventId: id,
          decision,
          evidenceRefs: refs,
          reason: why
        };
        const finalized = this.#db.prepare(`
          UPDATE execution_approval_ledger
          SET state=?, execution_result_json=?, failure_json=?, finalized_at=?
          WHERE approval_id=? AND execution_id=? AND state='consumed'
        `).run(
          decision === "confirmed_completed" ? "completed" : "failed",
          decision === "confirmed_completed" ? JSON.stringify(auditOutcome) : null,
          decision === "confirmed_failed" ? JSON.stringify(auditOutcome) : null,
          when, approval, execution
        );
        if (finalized.changes !== 1) throw new Error("execution ledger changed concurrently; reconciliation aborted");
      }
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

  getApprovalState(approvalId) {
    this.#assertOpen();
    const row = this.#db.prepare(
      "SELECT state, execution_result_json, failure_json, finalized_at FROM execution_approval_ledger WHERE approval_id=?"
    ).get(nonEmpty(approvalId, "approvalId"));
    return row ? Object.freeze({
      state: row.state,
      executionResult: row.execution_result_json ? JSON.parse(row.execution_result_json) : null,
      failure: row.failure_json ? JSON.parse(row.failure_json) : null,
      finalizedAt: row.finalized_at
    }) : null;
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
