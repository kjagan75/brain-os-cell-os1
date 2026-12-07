import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { AssociativeKnowledgeRetriever } from "../../e0042b/src/associative-retrieval.mjs";
import { persistLanguageAlignment, persistLanguageRecord } from "../src/brain-os-language-integration.mjs";

const provenance = {
  sourceId: "fixture:ta-en-seed",
  sourceType: "test-fixture",
  locator: "fixture-001",
  licence: "CC0-1.0",
  recordedAt: "2026-12-07T18:00:00.000Z"
};
const tamil = {
  schemaVersion: 1, recordId: "ta:lexeme:maram", language: "ta",
  unitType: "lexeme", register: "modern", surface: "மரம்",
  normalised: "மரம்", lemma: "மரம்",
  claims: [{
    claimId: "ta:maram:gloss:tree", type: "gloss", value: "tree",
    confidence: 0.95, evidenceRefs: ["fixture:ta-en-seed#maram"]
  }],
  provenance, reviewStatus: "reviewed"
};
const english = {
  schemaVersion: 1, recordId: "en:lexeme:tree", language: "en",
  unitType: "lexeme", register: "modern", surface: "tree",
  normalised: "tree", lemma: "tree",
  claims: [{
    claimId: "en:tree:gloss:மரம்", type: "gloss", value: "மரம்",
    confidence: 0.95, evidenceRefs: ["fixture:ta-en-seed#tree"]
  }],
  provenance, reviewStatus: "reviewed"
};
const alignment = {
  schemaVersion: 1, alignmentId: "align:ta-en:maram-tree",
  sourceLanguage: "ta", targetLanguage: "en",
  relationType: "translation", context: "basic vocabulary",
  source: { recordId: tamil.recordId, language: "ta", text: "மரம்", span: { start: 0, end: 3 } },
  target: { recordId: english.recordId, language: "en", text: "tree", span: { start: 0, end: 4 } },
  confidence: 0.95, provenance, reviewStatus: "reviewed"
};

async function makeStore(t) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-p4-1-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return new SqliteKnowledgeStore({ filePath: join(directory, "shared.sqlite") }).open();
}

function hydrate(store) {
  const records = store.list().map(item => ({ id: item.id, content: item.content, ...item.metadata }));
  return new KnowledgeClassification({ records, relations: store.listRelations() });
}

test("Tamil and English units and claims persist in the same shared SQLite knowledge store", async t => {
  const store = await makeStore(t);
  const ta = await persistLanguageRecord(tamil, store);
  const en = await persistLanguageRecord(english, store);
  assert.equal(ta.unit.id, "language-unit:ta:lexeme:maram");
  assert.equal(en.unit.id, "language-unit:en:lexeme:tree");
  assert.equal(ta.claims[0].metadata.tags.includes("language:ta"), true);
  assert.equal(en.claims[0].metadata.tags.includes("language:en"), true);
  assert.equal(store.count, 4);
  await store.close();
});

test("Tamil-to-English alignment is a proposed directed edge and survives restart", async t => {
  const filePathStore = await makeStore(t);
  await persistLanguageRecord(tamil, filePathStore);
  await persistLanguageRecord(english, filePathStore);
  const edge = await persistLanguageAlignment(alignment, filePathStore);
  assert.equal(edge.type, "translates_to");
  assert.equal(edge.from, "language-unit:ta:lexeme:maram");
  assert.equal(edge.to, "language-unit:en:lexeme:tree");
  assert.equal(edge.status, "proposed");
  assert.deepEqual(edge.evidenceRefs, []);
  const path = filePathStore.listRelations();
  assert.deepEqual(path, [edge]);
  await filePathStore.close();
});

test("shared associative retrieval follows Tamil-to-English alignment only in its stored direction", async t => {
  const store = await makeStore(t);
  await persistLanguageRecord(tamil, store);
  await persistLanguageRecord(english, store);
  await persistLanguageAlignment(alignment, store);
  const classification = hydrate(store);
  const retriever = new AssociativeKnowledgeRetriever({ classification });
  const result = retriever.search("மரம்");
  assert.ok(result.directMatches.some(match => match.record.id === "language-unit:ta:lexeme:maram"));
  assert.ok(result.related.some(match => match.record.id === "language-unit:en:lexeme:tree"));
  const reverse = retriever.search("tree");
  assert.ok(!reverse.related.some(match => match.record.id === "language-unit:ta:lexeme:maram"));
  await store.close();
});

test("alignment cannot be persisted before both language units exist", async t => {
  const store = await makeStore(t);
  await assert.rejects(persistLanguageAlignment(alignment, store), /endpoint not found/);
  assert.equal(store.listRelations().length, 0);
  await store.close();
});

test("WAL initialization opens the SQLite store without recursive retry", async t => {
  const store = await makeStore(t);
  assert.equal(store.revision, 0);
  await store.close();
});
