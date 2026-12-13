import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteExecutionReconciliationJournal } from "../runtime/sqlite-execution-reconciliation.mjs";

/**
 * Reconcile a consumed synthetic booking execution after a process restart.
 * This routine observes durable state and records a host-reviewed decision;
 * it never replays an action or reuses the consumed approval.
 */
export async function reconcileInterruptedBookingExecution({
  ledgerPath,
  databasePath,
  bookingId,
  executionId,
  recoveryProvider,
  verifyReviewerAttestation,
  verifyEvidenceReference,
  recordedAt = new Date().toISOString()
} = {}) {
  for (const [value, label] of [[ledgerPath, "ledgerPath"], [databasePath, "databasePath"],
    [bookingId, "bookingId"], [executionId, "executionId"]]) {
    if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " is required");
  }
  if (typeof recoveryProvider !== "function") throw new TypeError("a host recoveryProvider is required");
  if (typeof verifyReviewerAttestation !== "function") throw new TypeError("a host reviewer-attestation verifier is required");
  if (typeof verifyEvidenceReference !== "function") throw new TypeError("a host evidence-reference verifier is required");

  const store = await new SqliteKnowledgeStore({ filePath: databasePath }).open();
  let observed;
  try {
    observed = Object.freeze({
      bookingPersisted: Boolean(store.get("booking:" + bookingId)),
      confirmationPersisted: Boolean(store.get("booking-confirmation:" + bookingId))
    });
  } finally {
    await store.close();
  }

  const journal = await new SqliteExecutionReconciliationJournal({
    filePath: ledgerPath,
    verifyReviewerAttestation,
    verifyEvidenceReference
  }).open();
  try {
    const candidate = journal.listUnreconciled().find(item => item.executionId === executionId);
    if (!candidate) throw new Error("no consumed, unreconciled approval matches this executionId");
    if (candidate.taskId !== "booking-task:" + bookingId) {
      throw new Error("consumed approval belongs to a different booking task");
    }

    const supplied = await recoveryProvider({
      approvalId: candidate.approvalId,
      executionId,
      bookingId,
      observed
    });
    if (!supplied || typeof supplied !== "object" || !supplied.reviewerAttestation ||
        !Array.isArray(supplied.evidenceRefs) || typeof supplied.reason !== "string" ||
        typeof supplied.eventId !== "string" || !supplied.eventId.trim()) {
      throw new Error("recoveryProvider must return eventId, reviewerAttestation, evidenceRefs and reason");
    }
    const decision = supplied.decision;
    if (!["unknown", "confirmed_completed", "confirmed_failed"].includes(decision)) {
      throw new Error("recovery decision must be unknown, confirmed_completed or confirmed_failed");
    }
    if (decision === "confirmed_completed" &&
        !(observed.bookingPersisted && observed.confirmationPersisted)) {
      throw new Error("completion cannot be confirmed unless booking and confirmation are both durably present");
    }
    if (decision === "confirmed_failed" &&
        (observed.bookingPersisted || observed.confirmationPersisted)) {
      throw new Error("failure cannot be confirmed while any booking side effect is durably present");
    }
    if (decision === "unknown" && supplied.evidenceRefs.length !== 0) {
      throw new Error("unknown outcome must not carry completion or failure evidence");
    }
    if (decision !== "unknown" && supplied.evidenceRefs.length === 0) {
      throw new Error("a confirmed outcome requires independently verifiable evidence references");
    }

    const event = journal.recordDecision({
      eventId: supplied.eventId,
      approvalId: candidate.approvalId,
      executionId,
      decision,
      reviewerAttestation: supplied.reviewerAttestation,
      evidenceRefs: supplied.evidenceRefs,
      reason: supplied.reason,
      recordedAt
    });
    return Object.freeze({
      event,
      observed,
      approvalState: journal.getApprovalState(candidate.approvalId),
      actionReplayed: false,
      approvalReused: false
    });
  } finally {
    journal.close();
  }
}
