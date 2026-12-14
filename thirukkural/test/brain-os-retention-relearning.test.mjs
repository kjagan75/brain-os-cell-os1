import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { BrainOsSourceRegistry } from "../../brain-os/learning/ingestion.mjs";
import { runLanguageRelationAcquisition } from "../src/brain-os-language-relation-acquisition.mjs";

const recordedAt = "2026-12-08T12:00:00.000Z";
const source = {
  sourceId: "p43e:fixture",
  name: "P4.3E controlled retention fixture",
  sourceType: "dictionary",
  licence: "test-only",
  uri: "fixture://p43e",
  register: "standard",
  languages: ["ta", "en"]
};

async function withStore(run) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-p43e-"));
  const filePath = join(directory, "knowledge.sqlite");
  let store;
  try {
    store = await new SqliteKnowledgeStore({ filePath }).open();
    await store.addMany([
      { id: "ta:word:அறம்", content: "அறம்", metadata: { language: "ta", kind: "lexeme" } },
      { id: "en:concept:virtue", content: "virtue", metadata: { language: "en", kind: "concept" } }
    ]);
    await run({ filePath, store });
  } finally {
    if (store) { try { await store.close(); } catch { /* test may close it to simulate a process restart */ } }
    await rm(directory, { recursive: true, force: true });
  }
}

function acquireRelation(store) {
  return runLanguageRelationAcquisition({
    language: "ta",
    source,
    recordedAt,
    sourceRegistry: new BrainOsSourceRegistry(),
    knowledgeStore: store,
    relationships: [{
      from: "ta:word:அறம்",
      to: "en:concept:virtue",
      type: "translates_to",
      confidence: 0.62,
      locator: "kural:1:word:1",
      evidenceRefs: ["corpus:kural-1#word-1"]
    }]
  });
}

test("knowledge records and reviewed relations survive close and reopen", async () => {
  await withStore(async ({ filePath, store }) => {
    const acquired = await acquireRelation(store);
    assert.equal(acquired.accepted, 1);
    const relationId = acquired.relations[0].id;
    await store.reviewRelation(relationId, {
      status: "validated",
      confidence: 0.9,
      evidenceRefs: ["dictionary:ta:அறம்", "corpus:kural-1#word-1"],
      provenance: {
        sourceType: "external_reference",
        sourceRef: "review:independent-dictionary",
        recordedAt
      }
    });
    const revisionBeforeClose = store.revision;
    await store.close();

    const reopened = await new SqliteKnowledgeStore({ filePath }).open();
    try {
      assert.equal(reopened.get("ta:word:அறம்").content, "அறம்");
      assert.equal(reopened.get("en:concept:virtue").content, "virtue");
      assert.equal(reopened.getRelation(relationId).status, "validated");
      assert.equal(reopened.getRelation(relationId).confidence, 0.9);
      assert.equal(reopened.revision, revisionBeforeClose);
      assert.equal(reopened.count, 2);
    } finally {
      await reopened.close();
    }
  });
});

test("relearning the same evidence is idempotent and does not create another relation", async () => {
  await withStore(async ({ store }) => {
    const first = await acquireRelation(store);
    const second = await acquireRelation(store);
    assert.equal(first.accepted, 1);
    assert.equal(first.duplicates, 0);
    assert.equal(second.accepted, 0);
    assert.equal(second.duplicates, 1);
    assert.equal(store.listRelations().length, 1);
  });
});

test("correction is retained as a new version with an explicit supersession link", async () => {
  await withStore(async ({ store }) => {
    await store.add({
      id: "en:concept:virtue:v2",
      content: "righteous conduct",
      createdAt: recordedAt,
      metadata: {
        language: "en",
        kind: "corrected-gloss",
        supersedes: "en:concept:virtue",
        correctionReason: "independent contextual review",
        evidenceRefs: ["dictionary:ta:அறம்", "commentary:kural-1"]
      }
    });
    const corrected = store.get("en:concept:virtue:v2");
    assert.equal(corrected.content, "righteous conduct");
    assert.equal(corrected.metadata.supersedes, "en:concept:virtue");
    assert.equal(store.get("en:concept:virtue").content, "virtue");
    assert.equal(store.count, 3);
  });
});

test("failed duplicate writes leave the retained knowledge unchanged", async () => {
  await withStore(async ({ store }) => {
    const revision = store.revision;
    await assert.rejects(store.add({
      id: "ta:word:அறம்",
      content: "incorrect overwrite",
      metadata: { language: "ta" }
    }), /UNIQUE|constraint/i);
    assert.equal(store.revision, revision);
    assert.equal(store.get("ta:word:அறம்").content, "அறம்");
    assert.equal(store.count, 2);
  });
});
