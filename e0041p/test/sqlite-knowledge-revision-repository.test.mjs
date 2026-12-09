import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../src/sqlite-knowledge-revision-repository.mjs";

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-e005-revision-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "shared.sqlite");
}
const record = (id, content) => ({
  id, content, createdAt: "2026-12-09T10:00:00.000Z",
  metadata: { kind: "rule", status: "validated", confidence: 0.9, provenance: { sourceType: "experiment", sourceRef: "fixture", recordedAt: "2026-12-09T10:00:00.000Z" }, evidenceRefs: ["ev-1"] }
});

test("bootstraps an existing E004 record and resolves it from the shared database", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original belief"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  const head = revisions.bootstrapBelief({ beliefKey: "claim:population", recordId: "v1", reason: "Explicitly registered existing E004 knowledge", evidenceRefs: ["ev-1"], confidence: 0.9 });
  assert.equal(head.record.id, "v1");
  assert.equal(head.version, 1);
  assert.equal(store.count, 1);
  assert.equal(revisions.listEvents("claim:population")[0].eventType, "bootstrap");
  await revisions.close();
  await store.close();
});

test("revision appends a new shared knowledge record and preserves historical version", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original belief"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "bootstrap" });
  const head = revisions.reviseBelief({
    beliefKey: "claim:x", expectedCurrentRecordId: "v1", newRecord: record("v2", "Corrected belief"),
    reason: "Reliable contradictory evidence", observationRefs: ["obs-2"], evidenceRefs: ["ev-2"],
    evaluatorDecision: { outcome: "revise", gate: "passed" }, confidenceBefore: 0.9, confidenceAfter: 0.96
  });
  assert.equal(head.record.id, "v2");
  assert.equal(head.version, 2);
  assert.equal(store.get("v1").content, "Original belief");
  assert.equal(store.get("v2").content, "Corrected belief");
  assert.deepEqual(revisions.listEvents("claim:x").map(e => e.eventType), ["bootstrap", "revise"]);
  assert.equal(store.count, 2);
  await revisions.close();
  const reopened = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  assert.equal(reopened.getCurrent("claim:x").record.id, "v2");
  assert.equal(reopened.getHistoricalRecord("v1").content, "Original belief");
  await reopened.close();
  await store.close();
});

test("explicit bootstrap rejects missing records and duplicate belief keys", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Belief"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  assert.throws(() => revisions.bootstrapBelief({ beliefKey: "missing", recordId: "nope", reason: "test" }), /does not exist/);
  revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "test" });
  assert.throws(() => revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "duplicate" }), /already registered/);
  assert.equal(revisions.listEvents("claim:x").length, 1);
  await revisions.close();
  await store.close();
});

test("failed revision rolls back record, event and head atomically", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.addMany([record("v1", "Original"), record("already-exists", "Collision")]);
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "test" });
  const beforeCount = store.count;
  const beforeEvents = revisions.listEvents("claim:x").length;
  assert.throws(() => revisions.reviseBelief({
    beliefKey: "claim:x", expectedCurrentRecordId: "v1", newRecord: record("already-exists", "Conflict"),
    reason: "must rollback"
  }));
  assert.equal(store.count, beforeCount);
  assert.equal(revisions.listEvents("claim:x").length, beforeEvents);
  assert.equal(revisions.getCurrent("claim:x").record.id, "v1");
  await revisions.close();
  await store.close();
});

test("optimistic concurrency rejects stale revisions and decisions", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "test" });
  revisions.reviseBelief({ beliefKey: "claim:x", expectedCurrentRecordId: "v1", newRecord: record("v2", "Updated"), reason: "first" });
  assert.throws(() => revisions.reviseBelief({
    beliefKey: "claim:x", expectedCurrentRecordId: "v1", newRecord: record("v3", "Stale"), reason: "stale"
  }), /stale revision/);
  assert.throws(() => revisions.recordDecision({
    beliefKey: "claim:x", expectedCurrentRecordId: "v1", eventType: "challenge", reason: "stale"
  }), /stale decision/);
  assert.equal(store.get("v3"), null);
  assert.equal(revisions.getCurrent("claim:x").record.id, "v2");
  await revisions.close();
  await store.close();
});

test("challenge and reaffirm events append without changing the current version", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "test" });
  revisions.recordDecision({ beliefKey: "claim:x", expectedCurrentRecordId: "v1", eventType: "challenge", reason: "conflicting observation", observationRefs: ["obs-1"] });
  assert.equal(revisions.getCurrent("claim:x").status, "challenged");
  revisions.recordDecision({ beliefKey: "claim:x", expectedCurrentRecordId: "v1", eventType: "reaffirm", reason: "independent check supports belief", evidenceRefs: ["ev-2"] });
  assert.equal(revisions.getCurrent("claim:x").record.id, "v1");
  assert.equal(revisions.getCurrent("claim:x").status, "active");
  assert.deepEqual(revisions.listEvents("claim:x").map(e => e.eventType), ["bootstrap", "challenge", "reaffirm"]);
  await revisions.close();
  await store.close();
});
