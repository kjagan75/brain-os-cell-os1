import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { SqliteExecutionReconciliationJournal } from "./sqlite-execution-reconciliation.mjs";

const require = createRequire(new URL("../../e0041p/package.json", import.meta.url));
const Database = require("better-sqlite3");
const attestation = Object.freeze({ token: "host-signed-reviewer-attestation" });
const verifiedIdentity = {
  principalId: "reviewer-2", issuer: "test-idp", authMethod: "test-mfa", assertionId: "assertion-2",
  authenticatedAt: "2026-12-10T10:00:00.000Z"
};
const verifierOptions = {
  verifyReviewerAttestation: (candidate, context) => candidate === attestation && context.approvalId === "approval-1" ? verifiedIdentity : null,
  verifyEvidenceReference: (ref, context) => ({verified:true,reference:ref,approvalId:context.approvalId,executionId:context.executionId,decision:context.decision})
};
const approval = {
  approvalId: "approval-1", taskId: "task-1",
  binding: { taskDigest: "task-digest", planDigest: "plan-digest" },
  status: "approved_for_execution", decision: "approve",
  reviewedAt: "2026-12-10T09:55:00.000Z"
};
async function fixture(t, { openJournal = true } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-reconcile-"));
  const filePath = join(dir, "shared.sqlite");
  const db = new Database(filePath);
  db.exec(`
    CREATE TABLE execution_approval_ledger (
      approval_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, task_digest TEXT NOT NULL,
      plan_digest TEXT NOT NULL, reviewer_identity_json TEXT NOT NULL,
      state TEXT NOT NULL, created_at TEXT NOT NULL, reviewed_at TEXT NOT NULL,
      expires_at TEXT NOT NULL, consumed_at TEXT, execution_id TEXT UNIQUE,
      execution_result_json TEXT, failure_json TEXT, finalized_at TEXT,
      approval_record_json TEXT NOT NULL
    );
  `);
  db.prepare(`
    INSERT INTO execution_approval_ledger VALUES(?,?,?,?,?,'consumed',?,?,?,?,?,?,?, ?,?)
  `).run("approval-1","task-1","task-digest","plan-digest",JSON.stringify({principalId:"reviewer-1",issuer:"test-idp"}),
    "2026-12-10T09:50:00.000Z","2026-12-10T09:55:00.000Z",
    "2026-12-10T10:10:00.000Z","2026-12-10T09:56:00.000Z",
    "execution-1",null,null,null,JSON.stringify(approval));
  db.close();
  const journal = openJournal ? await new SqliteExecutionReconciliationJournal({ filePath, ...verifierOptions }).open() : null;
  t.after(async () => { journal?.close(); await rm(dir,{recursive:true,force:true}); });
  return { journal, filePath };
}
function decision(overrides = {}) {
  return {
    eventId: "event-1", approvalId: "approval-1", executionId: "execution-1",
    decision: "confirmed_completed", reviewerAttestation: attestation,
    evidenceRefs: ["verification://run/123"], reason: "Independent persisted-state verification",
    recordedAt: "2026-12-10T10:05:00.000Z", ...overrides
  };
}

test("lists consumed executions with no durable final outcome", async t => {
  const { journal } = await fixture(t);
  const items = journal.listUnreconciled();
  assert.equal(items.length,1);
  assert.equal(items[0].executionId,"execution-1");
  assert.equal(items[0].reconciliationStatus,"needs_reconciliation");
});

test("records an unknown outcome without falsely calling it failed", async t => {
  const { journal } = await fixture(t);
  const result = journal.recordDecision(decision({
    decision:"unknown", evidenceRefs:[], reason:"Process stopped before outcome was persisted"
  }));
  assert.equal(result.decision,"unknown");
  assert.equal(journal.listUnreconciled()[0].reconciliationStatus,"outcome_unknown");
});

test("allows unknown to be resolved only with new evidence", async t => {
  const { journal } = await fixture(t);
  journal.recordDecision(decision({decision:"unknown",evidenceRefs:[],reason:"Outcome not observable"}));
  journal.recordDecision(decision({
    eventId:"event-2",decision:"confirmed_completed",
    evidenceRefs:["verification://state/verified"]
  }));
  assert.equal(journal.listUnreconciled().length,0);
  assert.deepEqual(journal.getHistory("execution-1").map(x=>x.decision),["unknown","confirmed_completed"]);
});

test("rejects confirmed outcomes without evidence", async t => {
  const { journal } = await fixture(t);
  assert.throws(() => journal.recordDecision(decision({evidenceRefs:[]})),/evidence reference/);
});

test("rejects mismatched execution IDs and unverified reviewers", async t => {
  const { journal } = await fixture(t);
  assert.throws(() => journal.recordDecision(decision({executionId:"other"})),/consumed approval/);
  assert.throws(() => journal.recordDecision(decision({reviewerAttestation:{verified:true,principalId:"attacker"}})),/host-verified reconciliation reviewer identity/);
});

test("rejects backdated reconciliation events and future reviewer authentication", async t => {
  const { journal, filePath } = await fixture(t);
  journal.recordDecision(decision({
    decision:"unknown", evidenceRefs:[], reason:"Outcome not observable"
  }));
  assert.throws(() => journal.recordDecision(decision({
    eventId:"event-2", decision:"confirmed_completed",
    evidenceRefs:["verification://state/verified"],
    recordedAt:"2026-12-10T10:04:00.000Z"
  })),/time cannot move backwards/);
  const future = new SqliteExecutionReconciliationJournal({
    filePath, ...verifierOptions,
    verifyReviewerAttestation: () => ({...verifiedIdentity,authenticatedAt:"2026-12-10T10:06:00.000Z"})
  });
  await future.open();
  assert.throws(() => future.recordDecision(decision({eventId:"future-auth"})),/cannot occur after/);
  future.close();
});

test("confirmed outcomes are final and cannot be overwritten", async t => {
  const { journal } = await fixture(t);
  journal.recordDecision(decision());
  assert.throws(() => journal.recordDecision(decision({
    eventId:"event-2",decision:"confirmed_failed",evidenceRefs:["verification://failure"]
  })),/already recorded/);
});

test("journal events are immutable and survive restart", async t => {
  const { journal, filePath } = await fixture(t);
  journal.recordDecision(decision());
  const history = journal.getHistory("execution-1");
  assert.equal(history.length,1);
  journal.close();
  const reopened = await new SqliteExecutionReconciliationJournal({filePath,...verifierOptions}).open();
  assert.equal(reopened.getHistory("execution-1")[0].decision,"confirmed_completed");
  const db = new Database(filePath);
  assert.throws(() => db.prepare("DELETE FROM execution_reconciliation_events WHERE event_id=?").run("event-1"));
  assert.throws(() => db.prepare("UPDATE execution_reconciliation_events SET reason='tampered' WHERE event_id=?").run("event-1"));
  db.close();
  reopened.close();
  t.after(() => {});
});


test("two independent Node processes initialize the reconciliation journal WAL concurrently", async t => {
  const { filePath } = await fixture(t, { openJournal: false });
  const moduleUrl = new URL("./sqlite-execution-reconciliation.mjs", import.meta.url).href;
  const code = `import { SqliteExecutionReconciliationJournal } from ${JSON.stringify(moduleUrl)};
const journal = await new SqliteExecutionReconciliationJournal({filePath:process.argv[1],busyTimeoutMs:10000,verifyReviewerAttestation:()=>({principalId:"startup",issuer:"test-idp",authMethod:"test",assertionId:"startup",authenticatedAt:"2026-12-10T10:00:00.000Z"}),verifyEvidenceReference:(ref,context)=>({verified:true,reference:ref,approvalId:context.approvalId,executionId:context.executionId,decision:context.decision})}).open();
journal.close();`;
  const run = tag => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", code, filePath, tag], {stdio:"inherit"});
    child.on("error", reject);
    child.on("exit", code => code === 0 ? resolve() : reject(new Error("journal opener " + tag + " failed: " + code)));
  });
  await Promise.all([run("A"), run("B")]);
  const db = new Database(filePath);
  assert.equal(db.pragma("journal_mode", {simple:true}), "wal");
  assert.deepEqual(db.pragma("foreign_key_check"), []);
  db.close();
});


test("rejects evidence references not bound to the exact approval execution and outcome", async t => {
  const { filePath } = await fixture(t);
  const mismatched = new SqliteExecutionReconciliationJournal({
    filePath,
    ...verifierOptions,
    verifyEvidenceReference: (ref, context) => ({verified:true,reference:ref,approvalId:context.approvalId,executionId:"other-execution",decision:"confirmed_failed"})
  });
  await mismatched.open();
  assert.throws(() => mismatched.recordDecision(decision()),/evidence verification failed or evidence binding mismatch/);
  mismatched.close();
});

test("rejects recovery by the original approval reviewer within the same issuer", async t => {
  const { filePath } = await fixture(t);
  const sameReviewer = new SqliteExecutionReconciliationJournal({
    filePath,
    ...verifierOptions,
    verifyReviewerAttestation: () => ({...verifiedIdentity,principalId:"reviewer-1",issuer:"test-idp"})
  });
  await sameReviewer.open();
  assert.throws(() => sameReviewer.recordDecision(decision()),/must differ from the original approval reviewer/);
  sameReviewer.close();
});
