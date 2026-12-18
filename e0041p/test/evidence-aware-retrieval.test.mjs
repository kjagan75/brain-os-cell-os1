import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { SqliteKnowledgeStore } from "../src/sqlite-knowledge-store.mjs";
import { SqliteEvidenceLedger } from "../src/evidence-ledger.mjs";
import { SqliteKnowledgeRetrieval } from "../../e0042b/src/sqlite-knowledge-retrieval.mjs";
import { EvidenceAwareKnowledgeRetrieval } from "../../e0042b/src/evidence-aware-retrieval.mjs";

const provenance = { sourceType: "experiment", sourceRef: "e0044.2:test", recordedAt: "2026-12-18T10:00:00.000Z" };
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-e00442-"));
  const filePath = join(dir, "knowledge.sqlite");
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  const ledger = await new SqliteEvidenceLedger({ filePath }).open();
  const retrieval = new SqliteKnowledgeRetrieval({ store });
  t.after(async () => { await ledger.close().catch(() => {}); await store.close().catch(() => {}); await rm(dir, { recursive: true, force: true }); });
  return { filePath, store, ledger, retrieval, aware: new EvidenceAwareKnowledgeRetrieval({ retrieval, ledger }) };
}
async function addEvidence(ledger, id, content = "measured Lambda cold start latency") {
  return ledger.addEvidence({ id, sourceType: "experiment", sourceRef: "experiment://e00442/run-1", capturedAt: "2026-12-18T09:00:00.000Z", recordedAt: "2026-12-18T09:05:00.000Z", content });
}
async function addRecord(retrieval, id, evidenceRefs = ["ev-1"], content = "AWS Lambda cold start latency") {
  return retrieval.addRecord({ id, content, kind: "concept", status: "observed", confidence: 0.8, tags: [], provenance, evidenceRefs });
}

test("search reports verified, linked evidence for direct knowledge matches", async t => {
  const { ledger, retrieval, aware } = await fixture(t);
  await addEvidence(ledger, "ev-1");
  await addRecord(retrieval, "lambda");
  await ledger.linkEvidenceToKnowledge("lambda", "ev-1", { role: "supports" });
  const result = aware.search("Lambda");
  assert.equal(result.directMatches[0].record.evidenceStatus, "all_verified_linked");
  assert.equal(result.directMatches[0].record.evidence[0].integrity, "matches_stored_digest");
  assert.equal(result.evidenceSummary.allVerifiedLinked, 1);
  assert.match(result.evidenceSemantics, /does not authenticate/);
});

test("unregistered and registered-but-unlinked references are explicitly distinguished", async t => {
  const { ledger, retrieval, aware } = await fixture(t);
  await addEvidence(ledger, "ev-registered");
  await addRecord(retrieval, "unlinked", ["ev-registered"]);
  await addRecord(retrieval, "missing", ["ev-not-registered"]);
  const results = aware.search("Lambda").directMatches;
  const byId = new Map(results.map(item => [item.record.id, item.record]));
  assert.equal(byId.get("unlinked").evidenceStatus, "registered_but_unlinked");
  assert.equal(byId.get("missing").evidenceStatus, "unregistered_references");
  assert.equal(byId.get("missing").evidence[0].linked, false);
});

test("digest mismatch is surfaced and does not suppress the knowledge result", async t => {
  const { filePath, ledger, retrieval, aware } = await fixture(t);
  await addEvidence(ledger, "ev-tamper");
  await addRecord(retrieval, "tamper", ["ev-tamper"]);
  await ledger.linkEvidenceToKnowledge("tamper", "ev-tamper");
  const db = new Database(filePath);
  try {
    db.exec("DROP TRIGGER evidence_records_no_update");
    db.prepare("UPDATE evidence_records SET content=? WHERE evidence_id=?").run("modified payload", "ev-tamper");
  } finally { db.close(); }
  const result = aware.search("Lambda");
  assert.equal(result.directMatches.length, 1);
  assert.equal(result.directMatches[0].record.evidenceStatus, "integrity_mismatch");
  assert.equal(result.evidenceSummary.integrityMismatches, 1);
});

test("relation-path evidence is independently assessed against relation links", async t => {
  const { ledger, retrieval, aware } = await fixture(t);
  await addEvidence(ledger, "ev-record");
  await addEvidence(ledger, "ev-edge", "observed relationship between Lambda and latency");
  await addRecord(retrieval, "lambda", ["ev-record"], "AWS Lambda");
  await addRecord(retrieval, "latency", ["ev-record"], "request latency");
  await ledger.linkEvidenceToKnowledge("lambda", "ev-record");
  await ledger.linkEvidenceToKnowledge("latency", "ev-record");
  await retrieval.addRelation({ id: "r-latency", from: "lambda", to: "latency", type: "causes", status: "validated", confidence: 0.9, provenance, evidenceRefs: ["ev-edge"] });
  await ledger.linkEvidenceToRelation("r-latency", "ev-edge", { role: "supports" });
  const result = aware.search("Lambda");
  assert.equal(result.related[0].record.id, "latency");
  assert.equal(result.related[0].path[0].evidenceStatus, "all_verified_linked");
  assert.equal(result.related[0].path[0].evidence[0].id, "ev-edge");
});

test("knowledge with no evidence references remains visible but is marked accordingly", async t => {
  const { retrieval, aware } = await fixture(t);
  await addRecord(retrieval, "no-evidence", [], "AWS Lambda");
  const result = aware.search("Lambda");
  assert.equal(result.directMatches[0].record.evidenceStatus, "no_references");
  assert.equal(result.evidenceSummary.withoutReferences, 1);
});
