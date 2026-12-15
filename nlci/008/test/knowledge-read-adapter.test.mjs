import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KnowledgeClassification } from "../../../e0042b/src/knowledge-classification.mjs";
import { SqliteKnowledgeStore } from "../../../e0041p/src/sqlite-knowledge-store.mjs";
import { KnowledgeReadAdapter } from "../src/knowledge-read-adapter.mjs";

const recordedAt = "2026-12-15T10:00:00.000Z";
const provenance = { sourceType: "user_input", sourceRef: "test-source", recordedAt };
const knowledgeRecord = (id, overrides = {}) => ({
  id,
  content: "Knowledge content " + id,
  kind: "concept",
  status: "hypothesis",
  confidence: 0.63,
  tags: ["shared", "test"],
  provenance,
  evidenceRefs: ["evidence:" + id],
  ...overrides
});
const relation = (id, from, to) => ({
  id, from, to, type: "associated_with", status: "proposed",
  confidence: 0.4, provenance, evidenceRefs: ["evidence:relation:" + id]
});
async function sqliteFixture(t) {
  const directory = await mkdtemp(join(tmpdir(), "nlci-008e-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "knowledge.sqlite");
}

test("adapts E004.2B records into deterministic bounded pages", () => {
  const classification = new KnowledgeClassification({
    records: [knowledgeRecord("z"), knowledgeRecord("a"), knowledgeRecord("m")]
  });
  const adapter = new KnowledgeReadAdapter({ classification, maxPageSize: 2 });
  const first = adapter.listKnowledgeRecords({ limit: 2 });
  assert.deepEqual(first.records.map(record => record.id), ["a", "m"]);
  assert.ok(first.nextCursor);
  const second = adapter.listKnowledgeRecords({ limit: 2, cursor: first.nextCursor });
  assert.deepEqual(second.records.map(record => record.id), ["z"]);
  assert.equal(second.nextCursor, null);
  assert.equal(first.revision, second.revision);
});

test("preserves epistemic status, provenance, confidence, tags and evidence references", () => {
  const classification = new KnowledgeClassification({
    records: [knowledgeRecord("claim-1", { status: "refuted", confidence: 0.2 })]
  });
  const adapter = new KnowledgeReadAdapter({ classification });
  const record = adapter.getKnowledgeRecord("claim-1");
  assert.equal(record.status, "refuted");
  assert.equal(record.confidence, 0.2);
  assert.deepEqual(record.provenance, provenance);
  assert.deepEqual(record.tags, ["shared", "test"]);
  assert.deepEqual(record.evidenceRefs, ["evidence:claim-1"]);
  assert.equal(adapter.getKnowledgeRecord("missing"), null);
  assert.equal(Object.isFrozen(record), true);
});

test("adapts E004.2B relations without changing their status or evidence", () => {
  const classification = new KnowledgeClassification({
    records: [knowledgeRecord("a"), knowledgeRecord("b")],
    relations: [relation("r1", "a", "b")]
  });
  const adapter = new KnowledgeReadAdapter({ classification });
  const page = adapter.listKnowledgeRelations({ recordId: "a" });
  assert.equal(page.relations.length, 1);
  assert.equal(page.relations[0].status, "proposed");
  assert.deepEqual(page.relations[0].evidenceRefs, ["evidence:relation:r1"]);
});

test("rejects a continuation cursor after E004.2B changes", () => {
  const classification = new KnowledgeClassification({
    records: [knowledgeRecord("a"), knowledgeRecord("b"), knowledgeRecord("c")]
  });
  const adapter = new KnowledgeReadAdapter({ classification });
  const page = adapter.listKnowledgeRecords({ limit: 1 });
  classification.addRecord(knowledgeRecord("d"));
  assert.throws(
    () => adapter.listKnowledgeRecords({ limit: 1, cursor: page.nextCursor }),
    error => error.code === "stale_snapshot"
  );
});

test("adapts E004.1P SQLite metadata and uses its revision-bound keyset pages", async t => {
  const store = await new SqliteKnowledgeStore({ filePath: await sqliteFixture(t) }).open();
  t.after(() => store.close());
  await store.addMany(["a", "b", "c"].map(id => ({
    id,
    content: "Knowledge content " + id,
    createdAt: recordedAt,
    metadata: {
      kind: "concept", status: "validated", confidence: 0.91,
      confidenceMeaning: "source-declared review score; not calibrated probability",
      tags: ["sqlite"], provenance, evidenceRefs: ["evidence:" + id]
    }
  })));
  const adapter = new KnowledgeReadAdapter({ store, maxPageSize: 2 });
  const first = adapter.listKnowledgeRecords({ limit: 2 });
  assert.deepEqual(first.records.map(record => record.id), ["a", "b"]);
  assert.equal(first.records[0].status, "validated");
  assert.equal(first.records[0].confidenceMeaning, "source-declared review score; not calibrated probability");
  assert.deepEqual(first.records[0].evidenceRefs, ["evidence:a"]);
  assert.equal(first.records[0].createdAt, recordedAt);
  const second = adapter.listKnowledgeRecords({ limit: 2, cursor: first.nextCursor });
  assert.deepEqual(second.records.map(record => record.id), ["c"]);
  assert.equal(second.revision, first.revision);
});

test("rejects stale E004.1P cursors after a committed write", async t => {
  const store = await new SqliteKnowledgeStore({ filePath: await sqliteFixture(t) }).open();
  t.after(() => store.close());
  await store.addMany(["a", "b"].map(id => ({
    id, content: "Knowledge " + id,
    metadata: { ...knowledgeRecord(id) }
  })));
  const adapter = new KnowledgeReadAdapter({ store, maxPageSize: 1 });
  const page = adapter.listKnowledgeRecords({ limit: 1 });
  await store.add({ id: "c", content: "Knowledge c", metadata: { ...knowledgeRecord("c") } });
  assert.throws(
    () => adapter.listKnowledgeRecords({ limit: 1, cursor: page.nextCursor }),
    error => error.code === "stale_snapshot"
  );
});

test("rejects E004.1P rows whose metadata cannot be normalized", async t => {
  const store = await new SqliteKnowledgeStore({ filePath: await sqliteFixture(t) }).open();
  t.after(() => store.close());
  await store.add({ id: "bad", content: "Missing classification metadata", metadata: { tags: [] } });
  const adapter = new KnowledgeReadAdapter({ store });
  assert.throws(
    () => adapter.getKnowledgeRecord("bad"),
    error => error.code === "invalid_contract"
  );
});

test("enforces page-size bounds and requires exactly one backing source", () => {
  assert.throws(() => new KnowledgeReadAdapter(), /exactly one/);
  const classification = new KnowledgeClassification();
  assert.throws(() => new KnowledgeReadAdapter({ classification, store: {} }), /exactly one/);
  const adapter = new KnowledgeReadAdapter({ classification, maxPageSize: 2 });
  assert.throws(() => adapter.listKnowledgeRecords({ limit: 3 }), /limit/);
});

test("preserves exact E004.1P IDs and content rather than trimming source bytes", async t => {
  const store = await new SqliteKnowledgeStore({ filePath: await sqliteFixture(t) }).open();
  t.after(() => store.close());
  await store.add({
    id: " spaced-id ",
    content: "  exact source content  ",
    metadata: {
      kind: "concept", status: "observed", confidence: 0.5,
      provenance, evidenceRefs: []
    }
  });
  const adapter = new KnowledgeReadAdapter({ store });
  const record = adapter.getKnowledgeRecord(" spaced-id ");
  assert.equal(record.id, " spaced-id ");
  assert.equal(record.content, "  exact source content  ");
});
