import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../src/sqlite-knowledge-store.mjs";
import { SqliteEvidenceLedger } from "../src/evidence-ledger.mjs";
import { reconcileEvidenceReferences } from "../src/evidence-reference-adoption.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";

test("legacy E004.2 references are adopted only when registered evidence exists", async t => {
  const directory=await mkdtemp(join(tmpdir(),"brain-os-e0043-adoption-"));
  const filePath=join(directory,"knowledge.sqlite");
  const store=await new SqliteKnowledgeStore({filePath}).open();
  await store.addMany([{id:"k-1",content:"observed result"},{id:"k-2",content:"derived rule"}]);
  await store.addRelation({id:"r-1",from:"k-1",to:"k-2",type:"supports",status:"proposed",confidence:0.7,
    provenance:{sourceType:"experiment",sourceRef:"fixture",recordedAt:"2026-12-18T10:00:00Z"},evidenceRefs:[]});
  const ledger=await new SqliteEvidenceLedger({filePath}).open();
  t.after(async()=>{await ledger.close().catch(()=>{});await store.close().catch(()=>{});await rm(directory,{recursive:true,force:true});});
  await ledger.addEvidence({id:"ev-1",sourceType:"experiment",sourceRef:"fixture/1",capturedAt:"2026-12-18T09:00:00Z",content:"synthetic test evidence one"});
  await ledger.addEvidence({id:"ev-2",sourceType:"experiment",sourceRef:"fixture/2",capturedAt:"2026-12-18T09:01:00Z",content:"synthetic test evidence two"});
  const classification=new KnowledgeClassification({
    records:[{id:"k-1",content:"observed result",kind:"observation",status:"observed",confidence:0.8,tags:[],
      provenance:{sourceType:"experiment",sourceRef:"fixture",recordedAt:"2026-12-18T10:00:00Z"},evidenceRefs:["ev-1","ev-missing"]},
      {id:"k-2",content:"derived rule",kind:"rule",status:"hypothesis",confidence:0.6,tags:[],
      provenance:{sourceType:"system_inference",sourceRef:"fixture",recordedAt:"2026-12-18T10:00:00Z"},evidenceRefs:[]}],
    relations:[{id:"r-1",from:"k-1",to:"k-2",type:"supports",status:"proposed",confidence:0.7,
      provenance:{sourceType:"experiment",sourceRef:"fixture",recordedAt:"2026-12-18T10:00:00Z"},evidenceRefs:["ev-2"]}]
  });
  await assert.rejects(reconcileEvidenceReferences(classification,ledger,{strict:true}),/unregistered legacy evidence references/);
  assert.equal(ledger.listEvidenceForKnowledge("k-1").length,0,"strict preflight must not partially link");
  const first=await reconcileEvidenceReferences(classification,ledger);
  assert.equal(first.linked.length,2);
  assert.equal(first.unresolved.length,1);
  assert.equal(first.unresolved[0].evidenceId,"ev-missing");
  const second=await reconcileEvidenceReferences(classification,ledger);
  assert.equal(second.linked.length,0);
  assert.equal(second.alreadyLinked.length,2);
  assert.equal(ledger.listEvidenceForKnowledge("k-1")[0].role,"cites");
  assert.equal(ledger.listEvidenceForRelation("r-1")[0].role,"cites");
});
