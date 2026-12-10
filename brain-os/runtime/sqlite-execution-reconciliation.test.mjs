import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { Worker } from "node:worker_threads";
import { SqliteExecutionReconciliationJournal } from "./sqlite-execution-reconciliation.mjs";

const require = createRequire(new URL("../../e0041p/package.json", import.meta.url));
const Database = require("better-sqlite3");
const attestation = Object.freeze({ token: "host-signed-reviewer-attestation" });
const verifiedIdentity = {
  principalId: "reviewer-2", issuer: "test-idp", authMethod: "test-mfa",
  assertionId: "assertion-2", authenticatedAt: "2026-12-10T10:00:00.000Z"
};
const approval = {
  approvalId: "approval-1", taskId: "task-1",
  binding: { taskDigest: "task-digest", planDigest: "plan-digest" },
  status: "approved_for_execution", decision: "approve",
  reviewedAt: "2026-12-10T09:55:00.000Z"
};
const verifierOptions = {
  verifyReviewerAttestation: (candidate, context) =>
    candidate?.token === attestation.token && context.approvalId === "approval-1" ? verifiedIdentity : null,
  verifyEvidenceReference: (ref, context) => ref.startsWith("verification://trusted/") ? ({verified:true,reference:ref,approvalId:context.approvalId,executionId:context.executionId,decision:context.decision}) : null
};
async function fixture(t, { openJournal = true } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-reconcile-"));
  const filePath = join(dir, "shared.sqlite");
  const db = new Database(filePath);
  db.exec(`
    CREATE TABLE execution_approval_ledger (
      approval_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, task_digest TEXT NOT NULL,
      plan_digest TEXT NOT NULL, reviewer_identity_json TEXT NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('pending','consumed','completed','failed')),
      created_at TEXT NOT NULL, reviewed_at TEXT NOT NULL, expires_at TEXT NOT NULL,
      consumed_at TEXT, execution_id TEXT UNIQUE, execution_result_json TEXT,
      failure_json TEXT, finalized_at TEXT, approval_record_json TEXT NOT NULL
    );
  `);
  db.prepare(`
    INSERT INTO execution_approval_ledger VALUES(?,?,?,?,?,'consumed',?,?,?,?,?,?,?, ?,?)
  `).run("approval-1","task-1","task-digest","plan-digest",JSON.stringify({principalId:"reviewer-1",issuer:"test-idp",assertionId:"approval-assertion"}),
    "2026-12-10T09:50:00.000Z","2026-12-10T09:55:00.000Z",
    "2026-12-10T10:10:00.000Z","2026-12-10T09:56:00.000Z",
    "execution-1",null,null,null,JSON.stringify(approval));
  db.close();
  const journal = openJournal ? await new SqliteExecutionReconciliationJournal({ filePath, ...verifierOptions }).open() : null;
  t.after(async () => { journal?.close(); await rm(dir, {recursive:true,force:true}); });
  return { journal, filePath };
}
function decision(overrides = {}) {
  return {
    eventId: "event-1", approvalId: "approval-1", executionId: "execution-1",
    decision: "confirmed_completed", reviewerAttestation: attestation,
    evidenceRefs: ["verification://trusted/run/123"],
    reason: "Independent persisted-state verification",
    recordedAt: "2026-12-10T10:05:00.000Z", ...overrides
  };
}
async function openSecond(filePath) {
  return new SqliteExecutionReconciliationJournal({ filePath, ...verifierOptions }).open();
}

test("lists consumed executions with no durable final outcome", async t => {
  const { journal } = await fixture(t);
  const items = journal.listUnreconciled();
  assert.equal(items.length,1);
  assert.equal(items[0].executionId,"execution-1");
  assert.equal(items[0].reconciliationStatus,"needs_reconciliation");
});

test("records unknown without falsely finalizing the approval", async t => {
  const { journal } = await fixture(t);
  const result = journal.recordDecision(decision({
    decision:"unknown", evidenceRefs:[], reason:"Process stopped before outcome was persisted"
  }));
  assert.equal(result.decision,"unknown");
  assert.equal(journal.listUnreconciled()[0].reconciliationStatus,"outcome_unknown");
  assert.equal(journal.getApprovalState("approval-1").state,"consumed");
});

test("confirmed completion atomically finalizes the authoritative approval ledger", async t => {
  const { journal, filePath } = await fixture(t);
  journal.recordDecision(decision());
  assert.deepEqual(journal.getApprovalState("approval-1"), {
    state:"completed",
    executionResult:{
      source:"crash_reconciliation", reconciliationEventId:"event-1",
      decision:"confirmed_completed", evidenceRefs:["verification://trusted/run/123"],
      reason:"Independent persisted-state verification"
    },
    failure:null, finalizedAt:"2026-12-10T10:05:00.000Z"
  });
  assert.equal(journal.listUnreconciled().length,0);
  journal.close();
  const reopened = await openSecond(filePath);
  assert.equal(reopened.getApprovalState("approval-1").state,"completed");
  reopened.close();
  t.after(()=>{});
});

test("confirmed failure atomically finalizes as failed without inventing executor output", async t => {
  const { journal } = await fixture(t);
  journal.recordDecision(decision({decision:"confirmed_failed"}));
  const state = journal.getApprovalState("approval-1");
  assert.equal(state.state,"failed");
  assert.equal(state.executionResult,null);
  assert.equal(state.failure.source,"crash_reconciliation");
  assert.equal(state.failure.decision,"confirmed_failed");
});

test("allows unknown to be resolved only with newly verified evidence", async t => {
  const { journal } = await fixture(t);
  journal.recordDecision(decision({decision:"unknown",evidenceRefs:[],reason:"Outcome not observable"}));
  journal.recordDecision(decision({
    eventId:"event-2", decision:"confirmed_completed",
    evidenceRefs:["verification://trusted/state/verified"]
  }));
  assert.equal(journal.listUnreconciled().length,0);
  assert.deepEqual(journal.getHistory("execution-1").map(x=>x.decision),["unknown","confirmed_completed"]);
  assert.equal(journal.getApprovalState("approval-1").state,"completed");
});

test("rejects confirmed outcomes without evidence or evidence rejected by host verifier", async t => {
  const { journal } = await fixture(t);
  assert.throws(() => journal.recordDecision(decision({evidenceRefs:[]})),/evidence reference/);
  assert.throws(() => journal.recordDecision(decision({evidenceRefs:["verification://untrusted/fake"]})),/evidence verification failed/);
  assert.equal(journal.getApprovalState("approval-1").state,"consumed");
  assert.equal(journal.getHistory("execution-1").length,0);
});

test("rejects forged reviewer claims and requires host-issued attestation", async t => {
  const { journal } = await fixture(t);
  assert.throws(() => journal.recordDecision(decision({reviewerAttestation:{verified:true,principalId:"attacker"}})),/attestation verification failed/);
  assert.throws(() => journal.recordDecision(decision({reviewerAttestation:null})),/attestation verification failed/);
});

test("rejects mismatched execution IDs, backdated events and future reviewer authentication", async t => {
  const { journal, filePath } = await fixture(t);
  assert.throws(() => journal.recordDecision(decision({executionId:"other"})),/consumed approval/);
  journal.recordDecision(decision({decision:"unknown",evidenceRefs:[],reason:"Outcome not observable"}));
  assert.throws(() => journal.recordDecision(decision({
    eventId:"event-2", recordedAt:"2026-12-10T10:04:00.000Z"
  })),/time cannot move backwards/);
  const futureVerifier = {
    ...verifierOptions,
    verifyReviewerAttestation: () => ({...verifiedIdentity,authenticatedAt:"2026-12-10T10:06:00.000Z"})
  };
  const other = new SqliteExecutionReconciliationJournal({filePath,...futureVerifier});
  await other.open();
  assert.throws(() => other.recordDecision(decision({eventId:"event-3"})),/cannot occur after/);
  other.close();
});

test("two recovery writers contend behind a held SQLite write lock and serialize to one terminal outcome", async t => {
  const { journal, filePath } = await fixture(t);
  const lock = new Database(filePath);
  lock.pragma("busy_timeout = 5000");
  lock.exec("BEGIN IMMEDIATE");
  const workerSource = `
    const { parentPort, workerData } = require("node:worker_threads");
    (async () => {
      const { SqliteExecutionReconciliationJournal } = await import(workerData.moduleUrl);
      const token = { token: "host-signed-reviewer-attestation" };
      const j = await new SqliteExecutionReconciliationJournal({
        filePath: workerData.filePath, busyTimeoutMs: 5000,
        verifyReviewerAttestation: (candidate, context) => candidate?.token === token.token && context.approvalId === "approval-1" ? {
          principalId: "reviewer-2", issuer: "test-idp", assertionId: "worker-assertion",
          authenticatedAt: "2026-12-10T10:00:00.000Z"
        } : null,
        verifyEvidenceReference: (ref, context) => ({verified:true,reference:ref,approvalId:context.approvalId,executionId:context.executionId,decision:context.decision})
      }).open();
      parentPort.postMessage({ready:true});
      await new Promise(resolve => parentPort.once("message", resolve));
      parentPort.postMessage({attempting:true});
      try {
        j.recordDecision({
          eventId: workerData.eventId, approvalId:"approval-1", executionId:"execution-1",
          decision:workerData.decision, reviewerAttestation:token,
          evidenceRefs:["verification://trusted/" + workerData.eventId],
          reason:"Deterministic SQLite lock-contention test", recordedAt:"2026-12-10T10:05:00.000Z"
        });
        parentPort.postMessage({result:"committed"});
      } catch (error) {
        parentPort.postMessage({result:"rejected",code:error.code ?? null,message:error.message});
      } finally { j.close(); }
    })().catch(error => parentPort.postMessage({fatal:error.message}));
  `;
  const makeWorker = (eventId, outcome) => new Worker(workerSource, {eval:true,workerData:{
    filePath,moduleUrl:new URL("./sqlite-execution-reconciliation.mjs",import.meta.url).href,eventId,decision:outcome
  }});
  const workers=[makeWorker("worker-a","confirmed_completed"),makeWorker("worker-b","confirmed_failed")];
  t.after(async()=>{lock.close();await Promise.all(workers.map(w=>w.terminate()));});
  const waitMessage=(w,predicate)=>new Promise((resolve,reject)=>{
    const handler=m=>{if(predicate(m)){w.off("message",handler);resolve(m);} else if(m.fatal){w.off("message",handler);reject(new Error(m.fatal));}};
    w.on("message",handler);w.once("error",reject);
  });
  await Promise.all(workers.map(w=>waitMessage(w,m=>m.ready===true)));
  const attempts=workers.map(w=>waitMessage(w,m=>m.attempting===true));
  const resultsPromise=Promise.all(workers.map(w=>waitMessage(w,m=>Boolean(m.result))));
  for(const w of workers) w.postMessage({go:true});
  await Promise.all(attempts);
  // Both workers have reached the call site while a third connection owns the
  // RESERVED write lock. Releasing it now forces real SQLite writer contention.
  lock.exec("COMMIT");
  const results=await resultsPromise;
  assert.equal(results.filter(x=>x.result==="committed").length,1);
  assert.equal(results.filter(x=>x.result==="rejected").length,1);
  const rejected=results.find(x=>x.result==="rejected");
  assert.match(rejected.message,/reconciliation must match an existing consumed approval and execution ID/);
  assert.notEqual(rejected.code,"SQLITE_BUSY");
  assert.equal(journal.getHistory("execution-1").length,1);
  assert.ok(["completed","failed"].includes(journal.getApprovalState("approval-1").state));
});

test("journal append rolls back when ledger finalization is fault-injected to fail", async t => {
  const {journal,filePath}=await fixture(t), db=new Database(filePath);
  db.exec("CREATE TRIGGER reject_finalization BEFORE UPDATE ON execution_approval_ledger BEGIN SELECT RAISE(ABORT,'injected finalization failure'); END;");
  db.close();
  assert.throws(()=>journal.recordDecision(decision()),/injected finalization failure/);
  assert.equal(journal.getHistory("execution-1").length,0);
  assert.equal(journal.getApprovalState("approval-1").state,"consumed");
  journal.close();
  const reopened=await openSecond(filePath);
  assert.equal(reopened.getHistory("execution-1").length,0);
  assert.equal(reopened.getApprovalState("approval-1").state,"consumed");
  reopened.close();
});

test("same principal within the same issuer cannot approve and recover", async t => {
  const {journal,filePath}=await fixture(t);
  const same={...verifierOptions,verifyReviewerAttestation:()=>({...verifiedIdentity,principalId:"reviewer-1",issuer:"test-idp"})};
  const other=new SqliteExecutionReconciliationJournal({filePath,...same});
  await other.open();
  assert.throws(()=>other.recordDecision(decision()),/must differ from the original approval reviewer within the same issuer/);
  assert.equal(other.getHistory("execution-1").length,0);
  other.close();
});

test("same principal identifier from a different issuer is a distinct namespaced identity", async t => {
  const {journal,filePath}=await fixture(t);
  const distinct={...verifierOptions,verifyReviewerAttestation:()=>({...verifiedIdentity,principalId:"reviewer-1",issuer:"other-idp"})};
  const other=new SqliteExecutionReconciliationJournal({filePath,...distinct});
  await other.open();
  other.recordDecision(decision());
  assert.equal(other.getApprovalState("approval-1").state,"completed");
  other.close();
});

test("rejects malformed original reviewer identity without issuer namespace", async t => {
  const {journal,filePath}=await fixture(t);
  const db=new Database(filePath);
  db.prepare("UPDATE execution_approval_ledger SET reviewer_identity_json=? WHERE approval_id=?")
    .run(JSON.stringify({principalId:"reviewer-1"}),"approval-1");
  db.close();
  assert.throws(()=>journal.recordDecision(decision()),/original approval reviewer identity is missing a valid issuer or principalId/);
  assert.equal(journal.getHistory("execution-1").length,0);
});

test("rejects evidence references verified for another execution or outcome", async t => {
  const {filePath}=await fixture(t);
  const wrong={...verifierOptions,verifyEvidenceReference:(ref,context)=>({
    verified:true,reference:ref,approvalId:context.approvalId,executionId:"other-execution",decision:"confirmed_failed"
  })};
  const other=new SqliteExecutionReconciliationJournal({filePath,...wrong});
  await other.open();
  assert.throws(()=>other.recordDecision(decision()),/evidence verification failed or evidence binding mismatch/);
  assert.equal(other.getHistory("execution-1").length,0);
  assert.equal(other.getApprovalState("approval-1").state,"consumed");
  other.close();
});

test("foreign keys and append-only journal are enforced across restart", async t => {
  const { journal, filePath } = await fixture(t);
  journal.recordDecision(decision());
  journal.close();
  const reopened = await openSecond(filePath);
  const db = new Database(filePath);
  db.pragma("foreign_keys = ON");
  assert.throws(() => db.prepare("DELETE FROM execution_reconciliation_events WHERE event_id=?").run("event-1"));
  assert.throws(() => db.prepare("UPDATE execution_reconciliation_events SET reason='tampered' WHERE event_id=?").run("event-1"));
  assert.throws(() => db.prepare(`
    INSERT INTO execution_reconciliation_events VALUES('bad','missing','missing','unknown','{}','[]','bad','2026-12-10T10:06:00.000Z')
  `).run());
  assert.deepEqual(db.pragma("foreign_key_check"),[]);
  db.close();
  assert.equal(reopened.getApprovalState("approval-1").state,"completed");
  reopened.close();
  t.after(()=>{});
});


test("two independent Node processes initialize the verified reconciliation journal WAL concurrently", async t => {
  const { filePath } = await fixture(t, { openJournal: false });
  const moduleUrl = new URL("./sqlite-execution-reconciliation.mjs", import.meta.url).href;
  const code = `import { SqliteExecutionReconciliationJournal } from ${JSON.stringify(moduleUrl)};
const journal = await new SqliteExecutionReconciliationJournal({filePath:process.argv[1],busyTimeoutMs:10000,verifyReviewerAttestation:()=>({principalId:"startup",issuer:"test-idp",assertionId:"startup",authenticatedAt:"2026-12-10T10:00:00.000Z"}),verifyEvidenceReference:()=>true}).open();
journal.close();`;
  const run = tag => new Promise((resolve,reject) => { const child=spawn(process.execPath,["--input-type=module","-e",code,filePath,tag],{stdio:"inherit"}); child.on("error",reject); child.on("exit",code=>code===0?resolve():reject(new Error("journal opener "+tag+" failed: "+code))); });
  await Promise.all([run("A"),run("B")]);
  const db=new Database(filePath); assert.equal(db.pragma("journal_mode",{simple:true}),"wal"); assert.equal(db.pragma("quick_check")[0].quick_check,"ok"); assert.deepEqual(db.pragma("foreign_key_check"),[]); db.close();
});
