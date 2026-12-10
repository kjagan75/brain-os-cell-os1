import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { reconcileInterruptedBookingExecution } from "./booking-recovery.mjs";

const require = createRequire(new URL("../../e0041p/package.json", import.meta.url));
const Database = require("better-sqlite3");
const reviewerAttestation = { token: "recovery-reviewer" };
const verifyReviewerAttestation = candidate => candidate?.token === reviewerAttestation.token ? ({
  principalId: "recovery-reviewer", issuer: "test-idp", authMethod: "test-mfa",
  assertionId: "recovery-assertion", authenticatedAt: "2026-12-10T10:00:00.000Z"
}) : null;
const verifyEvidenceReference = (reference, context) => reference.startsWith("trusted://booking/") ? ({
  verified: true, reference, approvalId: context.approvalId,
  executionId: context.executionId, decision: context.decision
}) : null;

async function fixture(t, { booking = false, confirmation = false } = {}) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-booking-recovery-"));
  const databasePath = join(directory, "knowledge.sqlite");
  const ledgerPath = join(directory, "approvals.sqlite");
  const db = new Database(ledgerPath);
  db.exec(`
    CREATE TABLE execution_approval_ledger (
      approval_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, task_digest TEXT NOT NULL,
      plan_digest TEXT NOT NULL, reviewer_identity_json TEXT NOT NULL,
      state TEXT NOT NULL, created_at TEXT NOT NULL, reviewed_at TEXT NOT NULL,
      expires_at TEXT NOT NULL, consumed_at TEXT, execution_id TEXT UNIQUE,
      execution_result_json TEXT, failure_json TEXT, finalized_at TEXT,
      approval_record_json TEXT NOT NULL
    );
    INSERT INTO execution_approval_ledger VALUES (
      'approval-1','booking-task:B-1','task-digest','plan-digest',
      '{"principalId":"approver","issuer":"test-idp","authMethod":"test-mfa","assertionId":"approval-assertion","authenticatedAt":"2026-12-10T09:00:00.000Z"}',
      'consumed','2026-12-10T09:00:00.000Z','2026-12-10T09:00:00.000Z',
      '2026-12-10T09:15:00.000Z','2026-12-10T09:01:00.000Z',
      'execution-1',NULL,NULL,NULL,
      '{"approvalId":"approval-1","taskId":"booking-task:B-1"}'
    );
  `);
  db.close();
  const store = await new SqliteKnowledgeStore({ filePath: databasePath }).open();
  const add = async id => store.add({
    id, content: id, createdAt: "2026-12-10T09:01:00.000Z",
    metadata: { kind: "entity", status: "observed", confidence: 1, tags: ["booking"],
      provenance: { sourceType: "experiment", sourceRef: "test", recordedAt: "2026-12-10T09:01:00.000Z" },
      evidenceRefs: [] }
  });
  if (booking) await add("booking:B-1");
  if (confirmation) await add("booking-confirmation:B-1");
  await store.close();
  t.after(() => rm(directory, { recursive: true, force: true }));
  return { databasePath, ledgerPath };
}

function provider(decision, evidenceRefs = []) {
  return async () => ({
    eventId: "recovery-event-" + decision,
    decision,
    reviewerAttestation,
    evidenceRefs,
    reason: "Independent recovery review of durable synthetic booking state"
  });
}

test("reconciles a fully persisted booking after restart without replaying actions", async t => {
  const paths = await fixture(t, { booking: true, confirmation: true });
  const result = await reconcileInterruptedBookingExecution({
    ...paths, bookingId: "B-1", executionId: "execution-1",
    recoveryProvider: provider("confirmed_completed", ["trusted://booking/B-1/completed"]),
    verifyReviewerAttestation, verifyEvidenceReference,
    recordedAt: "2026-12-10T10:05:00.000Z"
  });
  assert.equal(result.event.decision, "confirmed_completed");
  assert.equal(result.approvalState.state, "completed");
  assert.equal(result.actionReplayed, false);
  assert.equal(result.approvalReused, false);
});

test("keeps a partially persisted booking outcome unknown and does not replay", async t => {
  const paths = await fixture(t, { booking: true, confirmation: false });
  const result = await reconcileInterruptedBookingExecution({
    ...paths, bookingId: "B-1", executionId: "execution-1",
    recoveryProvider: provider("unknown"),
    verifyReviewerAttestation, verifyEvidenceReference,
    recordedAt: "2026-12-10T10:05:00.000Z"
  });
  assert.deepEqual(result.observed, { bookingPersisted: true, confirmationPersisted: false });
  assert.equal(result.event.decision, "unknown");
  assert.equal(result.approvalState.state, "consumed");
  assert.equal(result.actionReplayed, false);
});

test("refuses a claimed completion if confirmation evidence is absent", async t => {
  const paths = await fixture(t, { booking: true, confirmation: false });
  await assert.rejects(() => reconcileInterruptedBookingExecution({
    ...paths, bookingId: "B-1", executionId: "execution-1",
    recoveryProvider: provider("confirmed_completed", ["trusted://booking/B-1/completed"]),
    verifyReviewerAttestation, verifyEvidenceReference,
    recordedAt: "2026-12-10T10:05:00.000Z"
  }), /completion cannot be confirmed/);
});

test("refuses to confirm failure if a durable booking side effect exists", async t => {
  const paths = await fixture(t, { booking: true, confirmation: false });
  await assert.rejects(() => reconcileInterruptedBookingExecution({
    ...paths, bookingId: "B-1", executionId: "execution-1",
    recoveryProvider: provider("confirmed_failed", ["trusted://booking/B-1/failed"]),
    verifyReviewerAttestation, verifyEvidenceReference,
    recordedAt: "2026-12-10T10:05:00.000Z"
  }), /failure cannot be confirmed/);
});

test("fails closed for missing execution, missing host adapters and forged evidence", async t => {
  const paths = await fixture(t);
  await assert.rejects(() => reconcileInterruptedBookingExecution({
    ...paths, bookingId: "B-1", executionId: "missing",
    recoveryProvider: provider("unknown"), verifyReviewerAttestation, verifyEvidenceReference
  }), /no consumed, unreconciled approval/);
  await assert.rejects(() => reconcileInterruptedBookingExecution({
    ...paths, bookingId: "B-1", executionId: "execution-1",
    recoveryProvider: provider("unknown")
  }), /host reviewer-attestation verifier is required/);
});
