import test from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../src/sqlite-knowledge-store.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { AssociativeKnowledgeRetriever } from "../../e0042b/src/associative-retrieval.mjs";

const provenance = {
  sourceType: "experiment",
  sourceRef: "test:p3-1",
  recordedAt: "2026-12-07T12:00:00.000Z"
};
const knowledge = (id, content, tags = []) => ({
  id,
  content,
  metadata: {
    kind: "concept",
    status: "observed",
    confidence: 0.8,
    tags,
    provenance,
    evidenceRefs: ["test:p3-1"]
  },
  createdAt: provenance.recordedAt
});
const relation = (id, from, to, status = "validated") => ({
  id, from, to, type: "associated_with", status, confidence: 0.92,
  provenance, evidenceRefs: status === "validated" ? ["test:p3-1"] : []
});

async function database(t) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-p3-1-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "knowledge.sqlite");
}

function classificationFromStore(store) {
  const records = store.list().map(item => ({ id: item.id, content: item.content, ...item.metadata }));
  return new KnowledgeClassification({ records, relations: store.listRelations() });
}

test("semantic relations survive close and reopen with evidence and provenance", async t => {
  const filePath = await database(t);
  const first = await new SqliteKnowledgeStore({ filePath }).open();
  await first.addMany([
    knowledge("concept-lambda", "AWS Lambda cold starts", ["aws", "performance"]),
    knowledge("concept-latency", "Cold start latency affects response time", ["latency"])
  ]);
  const expected = relation("rel-lambda-latency", "concept-lambda", "concept-latency");
  await first.addRelation(expected);
  assert.equal(first.revision, 3);
  assert.deepEqual(first.getRelation(expected.id), expected);
  await first.close();

  const reopened = await new SqliteKnowledgeStore({ filePath }).open();
  assert.deepEqual(reopened.listRelations(), [expected]);
  assert.deepEqual(reopened.getRelationsFor("concept-latency"), [expected]);

  const classification = classificationFromStore(reopened);
  const result = new AssociativeKnowledgeRetriever({ classification }).search("Lambda cold");
  assert.equal(result.directMatches[0].record.id, "concept-lambda");
  assert.equal(result.related[0].record.id, "concept-latency");
  assert.equal(result.related[0].path[0].id, expected.id);
  assert.deepEqual(result.related[0].path[0].evidenceRefs, expected.evidenceRefs);
  await reopened.close();
});

test("relation writes reject missing endpoints, self-links and invalid evidence", async t => {
  const store = await new SqliteKnowledgeStore({ filePath: await database(t) }).open();
  await store.add(knowledge("only", "One concept"));
  await assert.rejects(store.addRelation(relation("missing", "only", "absent")), /endpoint not found/);
  await assert.rejects(store.addRelation(relation("self", "only", "only")), /self-relations/);
  await assert.rejects(store.addRelation({
    ...relation("no-evidence", "only", "other"),
    status: "validated",
    evidenceRefs: []
  }), /requires at least one evidence reference/);
  assert.equal(store.listRelations().length, 0);
  await store.close();
});

test("relation status and confidence are validated before persistence", async t => {
  const store = await new SqliteKnowledgeStore({ filePath: await database(t) }).open();
  await store.addMany([knowledge("a", "A"), knowledge("b", "B")]);
  await assert.rejects(store.addRelation({ ...relation("bad-status", "a", "b"), status: "unknown" }), /unsupported knowledge relation status/);
  await assert.rejects(store.addRelation({ ...relation("bad-confidence", "a", "b"), confidence: 1.5 }), /confidence/);
  await assert.rejects(store.addRelation({ ...relation("bad-type", "a", "b"), type: "invented" }), /unsupported knowledge relation type/);
  assert.equal(store.listRelations().length, 0);
  await store.close();
});

test("duplicate relation IDs are rejected without changing stored relations", async t => {
  const store = await new SqliteKnowledgeStore({ filePath: await database(t) }).open();
  await store.addMany([knowledge("a", "A"), knowledge("b", "B"), knowledge("c", "C")]);
  const first = relation("same-id", "a", "b");
  await store.addRelation(first);
  await assert.rejects(store.addRelation({ ...first, to: "c" }));
  assert.deepEqual(store.listRelations(), [first]);
  await store.close();
});

test("schema version 1 database upgrades to relation schema version 2", async t => {
  const filePath = await database(t);
  const legacy = new Database(filePath);
  legacy.exec(`
    CREATE TABLE store_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE knowledge_records(
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      metadata_json TEXT NOT NULL
    );
  `);
  legacy.prepare("INSERT INTO store_meta(key,value) VALUES('schema_version','1')").run();
  legacy.prepare("INSERT INTO store_meta(key,value) VALUES('revision','1')").run();
  legacy.prepare("INSERT INTO knowledge_records(id,content,created_at,metadata_json) VALUES(?,?,?,?)")
    .run("legacy", "Existing knowledge", provenance.recordedAt, JSON.stringify(knowledge("legacy", "Existing knowledge").metadata));
  legacy.close();

  const upgraded = await new SqliteKnowledgeStore({ filePath }).open();
  assert.equal(upgraded.get("legacy").content, "Existing knowledge");
  assert.deepEqual(upgraded.listRelations(), []);
  assert.equal(upgraded.revision, 1);
  await upgraded.close();

  const check = new Database(filePath);
  assert.equal(check.prepare("SELECT value FROM store_meta WHERE key='schema_version'").pluck().get(), "2");
  check.close();
});
