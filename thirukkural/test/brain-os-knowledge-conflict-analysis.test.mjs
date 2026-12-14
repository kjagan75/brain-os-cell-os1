import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { analyseKnowledgeConflicts } from "../src/brain-os-knowledge-conflict-analysis.mjs";

const recordedAt = "2026-12-08T10:00:00.000Z";

async function withStore(run) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-conflict-analysis-"));
  const store = await new SqliteKnowledgeStore({ filePath: join(directory, "knowledge.sqlite") }).open();
  try {
    await store.addMany([
      { id: "ta:word:அறம்", content: "அறம்", metadata: { language: "ta" } },
      { id: "en:concept:virtue", content: "virtue", metadata: { language: "en" } },
      { id: "en:concept:righteous-conduct", content: "righteous conduct", metadata: { language: "en" } },
      { id: "en:concept:justice", content: "justice", metadata: { language: "en" } }
    ]);
    await run(store);
  } finally {
    await store.close();
    await rm(directory, { recursive: true, force: true });
  }
}

function relation({ id, to, type = "translates_to", status = "proposed", confidence = 0.6, evidenceRefs = [`evidence:${id}`] }) {
  return {
    id, from: "ta:word:அறம்", to, type, status, confidence,
    provenance: { sourceType: "imported_knowledge", sourceRef: `fixture:${id}`, recordedAt },
    evidenceRefs
  };
}

test("reports competing targets only for explicitly exclusive relation types", async () => {
  await withStore(async store => {
    await store.addRelation(relation({ id: "claim:virtue", to: "en:concept:virtue", status: "validated", confidence: 0.91 }));
    await store.addRelation(relation({ id: "claim:righteous", to: "en:concept:righteous-conduct", confidence: 0.68 }));
    await store.addRelation(relation({ id: "claim:rejected", to: "en:concept:justice", status: "rejected", confidence: 0.99 }));
    const beforeRevision = store.revision;
    const result = analyseKnowledgeConflicts({ knowledgeStore: store, exclusiveRelationTypes: ["translates_to"] });
    assert.equal(result.revision, beforeRevision);
    assert.equal(result.summary.competingConflictCount, 1);
    assert.equal(result.summary.competingClaimCount, 2);
    assert.equal(result.conflicts[0].state, "unresolved");
    assert.equal(result.conflicts[0].kind, "competing_claims");
    assert.deepEqual(result.conflicts[0].claims.map(claim => claim.relationId), ["claim:righteous", "claim:virtue"]);
    assert.ok(result.conflicts[0].claims.some(claim => claim.status === "validated"));
    assert.ok(result.conflicts[0].claims.some(claim => claim.status === "proposed"));
    assert.ok(result.conflicts[0].claims.every(claim => claim.evidenceRefs.length === 1));
    assert.equal(store.revision, beforeRevision);
    assert.equal(store.getRelation("claim:virtue").status, "validated");
    assert.equal(store.getRelation("claim:righteous").status, "proposed");
    assert.equal(store.getRelation("claim:rejected").status, "rejected");
  });
});

test("does not assume multiple translations are mutually exclusive by default", async () => {
  await withStore(async store => {
    await store.addRelation(relation({ id: "claim:virtue", to: "en:concept:virtue" }));
    await store.addRelation(relation({ id: "claim:righteous", to: "en:concept:righteous-conduct" }));
    const result = analyseKnowledgeConflicts({ knowledgeStore: store });
    assert.equal(result.conflicts.length, 0);
    assert.equal(result.summary.competingClaimCount, 0);
  });
});

test("surfaces explicit contradicts relations separately from inferred competing claims", async () => {
  await withStore(async store => {
    await store.addRelation(relation({
      id: "explicit:contradiction", to: "en:concept:justice", type: "contradicts",
      status: "validated", confidence: 0.88, evidenceRefs: ["review:evidence:17"]
    }));
    const result = analyseKnowledgeConflicts({ knowledgeStore: store });
    assert.equal(result.summary.explicitContradictionCount, 1);
    assert.equal(result.explicitContradictions[0].relationId, "explicit:contradiction");
    assert.equal(result.explicitContradictions[0].status, "validated");
    assert.equal(result.conflicts.length, 0);
  });
});

test("rejects malformed configuration and missing shared store API", () => {
  assert.throws(() => analyseKnowledgeConflicts(), /shared E004/);
  assert.throws(() => analyseKnowledgeConflicts({
    knowledgeStore: { listRelations: () => [] }, exclusiveRelationTypes: ["translates_to", ""]
  }), /non-empty relation types/);
});
