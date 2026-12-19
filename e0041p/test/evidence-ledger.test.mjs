import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { SqliteKnowledgeStore } from "../src/sqlite-knowledge-store.mjs";
import { SqliteEvidenceLedger } from "../src/evidence-ledger.mjs";

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(),"brain-os-e0043-"));
  const filePath = join(directory,"knowledge.sqlite");
  const store = await new SqliteKnowledgeStore({filePath}).open();
  await store.addMany([{id:"k-observation",content:"Measured response latency after idle period"},{id:"k-rule",content:"Provisioned concurrency reduces measured cold-start latency"}]);
  await store.addRelation({id:"r-supports",from:"k-observation",to:"k-rule",type:"supports",status:"proposed",confidence:0.8,provenance:{sourceType:"experiment",sourceRef:"exp-001",recordedAt:"2026-12-18T10:00:00.000Z"},evidenceRefs:[]});
  const ledger = await new SqliteEvidenceLedger({filePath}).open();
  t.after(async()=>{ await ledger.close().catch(()=>{}); await store.close().catch(()=>{}); await rm(directory,{recursive:true,force:true}); });
  return {filePath,store,ledger};
}

test("records immutable evidence with computed SHA-256 and verifies supplied content", async t => {
  const {ledger}=await fixture(t);
  const evidence=await ledger.addEvidence({id:"ev-measurement-001",sourceType:"experiment",sourceRef:"exp-001/run-7",capturedAt:"2026-12-18T09:00:00.000Z",recordedAt:"2026-12-18T09:05:00.000Z",mediaType:"text/plain",content:"p50=120ms;p95=240ms",metadata:{runId:7,environment:"test"}});
  assert.match(evidence.sha256,/^[a-f0-9]{64}$/);
  assert.equal(ledger.verifyEvidence(evidence.id).verified,true);
  assert.equal(ledger.verifyEvidence(evidence.id,"p50=121ms;p95=240ms").verified,false);
  assert.equal(ledger.getEvidence(evidence.id).metadata.runId,7);
});

test("links evidence to knowledge and relations and survives restart", async t => {
  const {filePath,ledger}=await fixture(t);
  await ledger.addEvidence({id:"ev-1",sourceType:"direct_observation",sourceRef:"sensor://latency/1",capturedAt:"2026-12-18T09:00:00Z",content:"observed latency sample"});
  await ledger.linkEvidenceToKnowledge("k-observation","ev-1",{role:"observes"});
  await ledger.linkEvidenceToRelation("r-supports","ev-1",{role:"supports"});
  assert.equal(ledger.listEvidenceForKnowledge("k-observation")[0].role,"observes");
  assert.equal(ledger.listEvidenceForRelation("r-supports")[0].role,"supports");
  await ledger.close();
  const reopened=await new SqliteEvidenceLedger({filePath}).open();
  try {
    assert.equal(reopened.verifyEvidence("ev-1").verified,true);
    assert.equal(reopened.listEvidenceForKnowledge("k-observation").length,1);
    assert.equal(reopened.listEvidenceForRelation("r-supports").length,1);
  } finally { await reopened.close(); }
});

test("rejects invalid evidence, invalid timestamps, oversized payloads and dangling links", async t => {
  const {ledger}=await fixture(t);
  await assert.rejects(ledger.addEvidence({sourceType:"unknown",sourceRef:"x",capturedAt:"2026-12-18T00:00:00Z",content:"x"}),/sourceType/);
  await assert.rejects(ledger.addEvidence({sourceType:"experiment",sourceRef:"x",capturedAt:"not-a-date",content:"x"}),/ISO-8601/);
  await assert.rejects(ledger.addEvidence({sourceType:"experiment",sourceRef:"x",capturedAt:"2026-12-18T00:00:00Z",content:"x".repeat(1_048_577)}),/1 MiB/);
  await assert.rejects(ledger.linkEvidenceToKnowledge("missing","ev-missing"),/target not found/);
  await assert.rejects(ledger.linkEvidenceToRelation("missing","ev-missing"),/target not found/);
});

test("enforces append-only evidence and evidence-link rows at the database boundary", async t => {
  const {filePath,ledger}=await fixture(t);
  await ledger.addEvidence({id:"ev-immutable",sourceType:"user_input",sourceRef:"user:note-1",capturedAt:"2026-12-18T00:00:00Z",content:"original"});
  await ledger.linkEvidenceToKnowledge("k-observation","ev-immutable");
  const db=new Database(filePath);
  try {
    assert.throws(()=>db.prepare("UPDATE evidence_records SET content='tampered' WHERE evidence_id='ev-immutable'").run(),/immutable/);
    assert.throws(()=>db.prepare("DELETE FROM evidence_records WHERE evidence_id='ev-immutable'").run(),/immutable/);
    assert.throws(()=>db.prepare("DELETE FROM knowledge_record_evidence WHERE evidence_id='ev-immutable'").run(),/immutable/);
  } finally { db.close(); }
});

test("requires E004.1P knowledge schema before opening", async t => {
  const directory=await mkdtemp(join(tmpdir(),"brain-os-e0043-empty-"));
  const filePath=join(directory,"empty.sqlite");
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const ledger=new SqliteEvidenceLedger({filePath});
  await assert.rejects(ledger.open(),/knowledge_records and knowledge_relations/);
});

test("evidence metadata is returned defensively and duplicate IDs or links are rejected", async t => {
  const {ledger}=await fixture(t);
  const added=await ledger.addEvidence({id:"ev-copy",sourceType:"external_reference",sourceRef:"https://example.invalid/ref",capturedAt:"2026-12-18T00:00:00Z",content:"reference excerpt",metadata:{label:"original"}});
  added.metadata.label="caller mutation";
  assert.equal(ledger.getEvidence("ev-copy").metadata.label,"original");
  await assert.rejects(ledger.addEvidence({id:"ev-copy",sourceType:"external_reference",sourceRef:"https://example.invalid/ref",capturedAt:"2026-12-18T00:00:00Z",content:"duplicate"}));
  await ledger.linkEvidenceToKnowledge("k-observation","ev-copy");
  await assert.rejects(ledger.linkEvidenceToKnowledge("k-observation","ev-copy"));
  await assert.rejects(ledger.linkEvidenceToKnowledge("k-observation","no-such-evidence"),/evidence not found/);
  assert.equal(ledger.listEvidence({sourceRef:"https://example.invalid/ref"}).length,1);
});

test("evidence-linked knowledge and relations cannot be deleted through cascading foreign keys", async t => {
  const {filePath,store,ledger}=await fixture(t);
  await ledger.addEvidence({id:"ev-retention",sourceType:"experiment",sourceRef:"exp/retention",capturedAt:"2026-12-18T00:00:00Z",content:"retention evidence"});
  await ledger.linkEvidenceToKnowledge("k-observation","ev-retention");
  await ledger.linkEvidenceToRelation("r-supports","ev-retention");
  const db=new Database(filePath);
  try {
    assert.throws(
      ()=>db.prepare("DELETE FROM knowledge_records WHERE id='k-observation'").run(),
      /immutable/
    );
    assert.throws(
      ()=>db.prepare("DELETE FROM knowledge_relations WHERE relation_id='r-supports'").run(),
      /immutable/
    );
    assert.ok(store.get("k-observation"));
    assert.ok(store.getRelation("r-supports"));
    assert.equal(ledger.listEvidenceForKnowledge("k-observation").length,1);
    assert.equal(ledger.listEvidenceForRelation("r-supports").length,1);
  } finally { db.close(); }
});

test("rejects calendar-invalid ISO timestamps rather than normalising them", async t => {
  const {ledger}=await fixture(t);
  await assert.rejects(
    ledger.addEvidence({sourceType:"experiment",sourceRef:"exp/date",capturedAt:"2026-02-30T12:00:00Z",content:"invalid date"}),
    /ISO-8601/
  );
});
