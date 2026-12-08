import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { reviewLanguageRelations } from "../src/brain-os-language-relation-review.mjs";

const reviewedAt = "2026-12-08T14:00:00.000Z";
const reviewer = {
  sourceType: "external_reference",
  sourceRef: "reviewer:independent-assessment"
};

async function fixture(run) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-relation-review-"));
  const store = await new SqliteKnowledgeStore({ filePath: join(directory, "knowledge.sqlite") }).open();
  try {
    await store.addMany([
      { id: "ta:word:அறம்", content: "அறம்", metadata: { language: "ta" } },
      { id: "en:concept:virtue", content: "virtue", metadata: { language: "en" } }
    ]);
    await store.addRelation({
      id: "relation:virtue", from: "ta:word:அறம்", to: "en:concept:virtue",
      type: "translates_to", status: "proposed", confidence: 0.62,
      provenance: {
        sourceType: "imported_knowledge", sourceRef: "corpus:1#line:10",
        recordedAt: "2026-12-08T12:00:00.000Z"
      },
      evidenceRefs: ["corpus:1#line:10"]
    });
    await run(store);
  } finally {
    await store.close();
    await rm(directory, { recursive: true, force: true });
  }
}

test("validates a proposed relation only after independent evidence verification", async () => {
  await fixture(async store => {
    const verified = [];
    const result = await reviewLanguageRelations({
      knowledgeStore: store, reviewedAt,
      verifyEvidence: async ref => { verified.push(ref); return ref === "dictionary:entry:1"; },
      decisions: [{
        relationId: "relation:virtue", status: "validated", confidence: 0.91,
        evidenceRefs: ["dictionary:entry:1"], reviewer
      }]
    });
    assert.equal(result.reviewed, 1);
    assert.deepEqual(verified, ["dictionary:entry:1"]);
    assert.equal(store.getRelation("relation:virtue").status, "validated");
    assert.equal(store.getRelation("relation:virtue").confidence, 0.91);
    assert.deepEqual(store.getRelation("relation:virtue").evidenceRefs, ["dictionary:entry:1"]);
  });
});

test("rejects a proposed relation with verified contradictory evidence", async () => {
  await fixture(async store => {
    const result = await reviewLanguageRelations({
      knowledgeStore: store, reviewedAt,
      verifyEvidence: async ref => ref === "counterexample:1",
      decisions: [{
        relationId: "relation:virtue", status: "rejected", confidence: 0.96,
        evidenceRefs: ["counterexample:1"], reviewer
      }]
    });
    assert.equal(result.reviewed, 1);
    assert.equal(store.getRelation("relation:virtue").status, "rejected");
  });
});

test("does not review without independent, verifiable evidence", async () => {
  await fixture(async store => {
    const result = await reviewLanguageRelations({
      knowledgeStore: store, reviewedAt,
      verifyEvidence: async () => false,
      decisions: [
        {
          relationId: "relation:virtue", status: "validated", confidence: 0.9,
          evidenceRefs: ["corpus:1#line:10"], reviewer
        },
        {
          relationId: "relation:virtue", status: "validated", confidence: 0.9,
          evidenceRefs: ["dictionary:entry:1"], reviewer
        }
      ]
    });
    assert.equal(result.reviewed, 0);
    assert.equal(result.unresolved, 2);
    assert.equal(store.getRelation("relation:virtue").status, "proposed");
  });
});

test("keeps unknown and already reviewed relations unresolved", async () => {
  await fixture(async store => {
    await store.reviewRelation("relation:virtue", {
      status: "rejected", confidence: 0.8, evidenceRefs: ["counterexample:old"],
      provenance: { sourceType: "experiment", sourceRef: "test:old", recordedAt: reviewedAt }
    });
    const result = await reviewLanguageRelations({
      knowledgeStore: store, reviewedAt, verifyEvidence: async () => true,
      decisions: [
        {
          relationId: "missing", status: "validated", confidence: 0.9,
          evidenceRefs: ["evidence:new"], reviewer
        },
        {
          relationId: "relation:virtue", status: "validated", confidence: 0.9,
          evidenceRefs: ["evidence:new"], reviewer
        }
      ]
    });
    assert.equal(result.reviewed, 0);
    assert.equal(result.unresolved, 2);
    assert.equal(store.getRelation("relation:virtue").status, "rejected");
  });
});
