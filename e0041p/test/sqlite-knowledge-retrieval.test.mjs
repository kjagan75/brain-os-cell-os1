import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRetrieval } from "../../e0042b/src/sqlite-knowledge-retrieval.mjs";

const provenance = {
  sourceType: "experiment",
  sourceRef: "test:e0044",
  recordedAt: "2026-12-18T10:00:00.000Z"
};
const record = (id, content, tags = []) => ({
  id, content, kind: "concept", status: "observed", confidence: 0.8,
  tags, provenance, evidenceRefs: ["test:e0044"]
});
const relation = (id, from, to, type = "associated_with", status = "validated") => ({
  id, from, to, type, status, confidence: 0.9, provenance,
  evidenceRefs: ["test:e0044"]
});
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-e0044-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filePath = join(dir, "knowledge.sqlite");
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  t.after(() => store.close().catch(() => {}));
  return { filePath, store };
}

test("classified records and semantic relations hydrate from SQLite after restart", async t => {
  const { filePath, store } = await fixture(t);
  const retrieval = new SqliteKnowledgeRetrieval({ store });
  await retrieval.addRecord(record("lambda", "AWS Lambda cold starts affect latency", ["aws"]));
  await retrieval.addRecord(record("latency", "Cold start latency affects response time"));
  await retrieval.addRelation(relation("r-lambda-latency", "lambda", "latency", "causes"));
  const expectedRevision = store.revision;
  await store.close();

  const reopened = await new SqliteKnowledgeStore({ filePath }).open();
  t.after(() => reopened.close().catch(() => {}));
  const restored = new SqliteKnowledgeRetrieval({ store: reopened });
  assert.equal(restored.revision, expectedRevision);
  assert.equal(restored.listRecords().length, 2);
  assert.equal(restored.listRelations().length, 1);
  const result = restored.search("Lambda cold");
  assert.equal(result.directMatches[0].record.id, "lambda");
  assert.equal(result.related[0].record.id, "latency");
  assert.equal(result.related[0].path[0].type, "causes");
});

test("unclassified persistence records are not silently promoted to knowledge", async t => {
  const { store } = await fixture(t);
  await store.add({ id: "raw", content: "ordinary application data", metadata: { owner: "test" } });
  const retrieval = new SqliteKnowledgeRetrieval({ store });
  assert.deepEqual(retrieval.listRecords(), []);
  assert.deepEqual(retrieval.listRelations(), []);
});

test("validated knowledge retains required evidence references across persistence", async t => {
  const { store } = await fixture(t);
  const retrieval = new SqliteKnowledgeRetrieval({ store });
  await retrieval.addRecord({ ...record("rule", "A validated rule with evidence"), status: "validated" });
  assert.deepEqual(retrieval.getRecord("rule").evidenceRefs, ["test:e0044"]);
});

test("rejects malformed stored classification rather than guessing missing fields", async t => {
  const { store } = await fixture(t);
  await store.add({
    id: "bad", content: "untyped",
    metadata: { brainOsClassification: { schemaVersion: 1, kind: "unknown" } }
  });
  assert.throws(() => new SqliteKnowledgeRetrieval({ store }), /unsupported knowledge kind/);
});

test("refresh observes later committed writes and exposes the new store revision", async t => {
  const { store } = await fixture(t);
  const retrieval = new SqliteKnowledgeRetrieval({ store });
  const before = retrieval.revision;
  await store.add({
    id: "new", content: "A newly persisted observation",
    metadata: {
      brainOsClassification: {
        schemaVersion: 1, kind: "observation", status: "observed", confidence: 0.7,
        tags: [], provenance, evidenceRefs: ["test:e0044"]
      }
    }
  });
  const refreshed = retrieval.refresh();
  assert.ok(refreshed.revision > before);
  assert.equal(retrieval.getRecord("new").content, "A newly persisted observation");
});
