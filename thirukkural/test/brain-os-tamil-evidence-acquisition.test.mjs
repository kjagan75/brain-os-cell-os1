import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { acquireTamilEvidence } from "../src/brain-os-tamil-evidence-acquisition.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";

const source = {
  sourceId: "tamil-dictionary:curated-test",
  name: "Curated Tamil lexical source",
  sourceType: "external_reference",
  licence: "CC-BY-4.0",
  uri: "https://example.org/tamil-dictionary",
  register: "standard",
  languages: ["ta"]
};
const entries = [{
  locator: "https://example.org/tamil-dictionary/aram",
  text: "அறம் என்பது நற்பண்பு.",
  tokens: [{ surface: "அறம்", lemma: "அறம்", category: "noun", english: "virtue" }]
}];

async function tempDb(t) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-tamil-evidence-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "brain-os.sqlite");
}

test("admits independently verified Tamil lexical evidence through shared P2 and E004 SQLite", async t => {
  const filePath = await tempDb(t);
  const response = await acquireTamilEvidence({
    source, entries, filePath, runId: "p44b-verified-aram",
    recordedAt: "2026-12-08T00:00:00.000Z",
    verifyEvidence: async locator => locator === entries[0].locator
  });
  assert.equal(response.run.status, "completed");
  assert.equal(response.run.accepted, 1);

  const store = await new SqliteKnowledgeStore({ filePath }).open();
  const records = store.list();
  assert.equal(records.length, 2);
  assert.ok(records.every(record => record.metadata.status === "hypothesis"));
  const payloads = records.map(record => JSON.parse(record.content));
  assert.ok(payloads.some(item => item.claim?.type === "gloss" && item.claim.value === "virtue"));
  assert.ok(payloads.every(item => item.provenance.sourceId === source.sourceId));
  await store.close();
});

test("rejects unverifiable evidence before writing any knowledge", async t => {
  const filePath = await tempDb(t);
  await assert.rejects(() => acquireTamilEvidence({
    source, entries, filePath, runId: "p44b-unverified",
    verifyEvidence: async () => false
  }), /independent evidence verification failed/);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  assert.equal(store.count, 0);
  await store.close();
});

test("rejects a lexical claim whose surface is absent from its cited source text", async t => {
  const filePath = await tempDb(t);
  const invalid = [{ ...entries[0], text: "தமிழ் மொழி சிறந்தது." }];
  await assert.rejects(() => acquireTamilEvidence({
    source, entries: invalid, filePath, runId: "p44b-wrong-span",
    verifyEvidence: async () => true
  }), /token surface is not present/);
});

test("does not accept an invalid or unlicensed source descriptor", async t => {
  const filePath = await tempDb(t);
  await assert.rejects(() => acquireTamilEvidence({
    source: { ...source, licence: "" }, entries, filePath, runId: "p44b-no-licence",
    verifyEvidence: async () => true
  }), /source must identify an HTTPS external reference/);
});
