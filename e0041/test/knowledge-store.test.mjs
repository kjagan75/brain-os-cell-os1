import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PersistentKnowledgeStore } from "../src/knowledge-store.mjs";

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-e0041-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "knowledge.json");
}

test("records survive closing and reopening a fresh store instance", async t => {
  const filePath = await fixture(t);
  const first = await new PersistentKnowledgeStore({ filePath }).open();
  const expected = [];
  for (let i = 0; i < 100; i++) {
    expected.push(await first.add({ id: "record-" + i, content: "knowledge item " + i,
      metadata: { source: "test", ordinal: i } }));
  }
  assert.equal(first.revision, 100);
  await first.close();
  const second = await new PersistentKnowledgeStore({ filePath }).open();
  assert.equal(second.count, 100);
  assert.deepEqual(second.list(), expected);
  assert.deepEqual(second.get("record-42"), expected[42]);
});

test("revision increments once for each successful write", async t => {
  const store = await new PersistentKnowledgeStore({ filePath: await fixture(t) }).open();
  assert.equal(store.revision, 0);
  await store.add({ content: "first" });
  assert.equal(store.revision, 1);
  await store.add({ content: "second" });
  assert.equal(store.revision, 2);
});

test("duplicate IDs and invalid records do not mutate the store", async t => {
  const store = await new PersistentKnowledgeStore({ filePath: await fixture(t) }).open();
  await store.add({ id: "fixed", content: "original" });
  await assert.rejects(store.add({ id: "fixed", content: "duplicate" }), /duplicate/);
  await assert.rejects(store.add({ content: " " }), /content/);
  await assert.rejects(store.add({ content: "bad metadata", metadata: new Date() }), /plain JSON/);
  assert.equal(store.count, 1);
  assert.equal(store.revision, 1);
  assert.equal(store.get("fixed").content, "original");
});

test("tampered data fails checksum validation without resetting the store", async t => {
  const filePath = await fixture(t);
  const store = await new PersistentKnowledgeStore({ filePath }).open();
  await store.add({ id: "safe", content: "keep me" });
  const envelope = JSON.parse(await readFile(filePath, "utf8"));
  envelope.payload.records[0].content = "tampered";
  await writeFile(filePath, JSON.stringify(envelope));
  await assert.rejects(new PersistentKnowledgeStore({ filePath }).open(), /checksum mismatch/);
  assert.match(await readFile(filePath, "utf8"), /tampered/);
});

test("read APIs return defensive copies and preserve insertion order", async t => {
  const store = await new PersistentKnowledgeStore({ filePath: await fixture(t) }).open();
  const created = await store.add({ id: "one", content: "first", metadata: { nested: { value: 1 } } });
  created.metadata.nested.value = 99;
  const listed = store.list();
  listed[0].content = "mutated";
  assert.equal(store.get("one").metadata.nested.value, 1);
  await store.add({ id: "two", content: "second" });
  assert.deepEqual(store.list().map(row => row.id), ["one", "two"]);
});

test("invalid JSON and unsupported schema fail closed", async t => {
  const filePath = await fixture(t);
  await writeFile(filePath, "{broken");
  await assert.rejects(new PersistentKnowledgeStore({ filePath }).open(), /valid JSON/);
  await writeFile(filePath, JSON.stringify({ payload: { format: "brain-os-knowledge-store",
    schemaVersion: 999, revision: 0, records: [] }, checksum: "not-a-valid-digest" }));
  await assert.rejects(new PersistentKnowledgeStore({ filePath }).open(), /checksum mismatch/);
});

test("concurrent writes are serialized without losing records or revisions", async t => {
  const filePath = await fixture(t);
  const store = await new PersistentKnowledgeStore({ filePath }).open();
  await Promise.all(Array.from({ length: 25 }, (_, i) =>
    store.add({ id: "parallel-" + i, content: "parallel knowledge " + i })));
  assert.equal(store.count, 25);
  assert.equal(store.revision, 25);
  assert.equal(new Set(store.list().map(row => row.id)).size, 25);
  await store.close();
  const restored = await new PersistentKnowledgeStore({ filePath }).open();
  assert.equal(restored.count, 25);
  assert.equal(restored.revision, 25);
});
