import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../../e0041p/src/sqlite-knowledge-revision-repository.mjs";
import { SharedKnowledgeLearningCycle } from "./knowledge-improvement.mjs";

async function setup(t, probability = 0.9) {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-e005-cycle-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filePath = join(dir, "shared.sqlite");
  const sqlite = await new SqliteKnowledgeStore({ filePath }).open();
  const classification = new KnowledgeClassification();
  const createdAt = "2026-12-09T10:00:00.000Z";
  const record = {
    id: "belief-v1", content: "The measured outcome is usually positive",
    createdAt, metadata: { learningState: { probability, context: "region-a" } }
  };
  await sqlite.add(record);
  classification.addRecord({
    id: record.id, content: record.content, kind: "rule", status: "validated",
    confidence: 0.9, tags: [], provenance: { sourceType: "experiment", sourceRef: "fixture", recordedAt: createdAt },
    evidenceRefs: ["initial-evidence"]
  });
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  const cycle = new SharedKnowledgeLearningCycle({ classificationStore: classification, revisionRepository: revisions });
  cycle.bootstrap({ beliefKey: "claim:region-a", recordId: record.id });
  t.after(async () => { await revisions.close(); await sqlite.close(); });
  return { cycle, revisions, classification };
}
function observation(index, value, overrides = {}) {
  return {
    value, context: "region-a", sourceId: "source-" + index,
    lineageId: "lineage-" + index, evidenceRef: "evidence-" + index,
    quality: 0.95, integrity: "verified", observedAt: 1800000000000 + index,
    ...overrides
  };
}

test("prediction is recorded before observation and carries current shared belief version", async t => {
  const { cycle } = await setup(t);
  const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  assert.equal(prediction.probability, 0.9);
  assert.equal(prediction.version, 1);
  assert.equal(cycle.getTrace()[0].type, "prediction");
});

test("one contradictory observation challenges but does not revise immutable knowledge", async t => {
  const { cycle, revisions } = await setup(t);
  const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const result = cycle.observe({ predictionId: prediction.predictionId, observation: observation(1, false) });
  assert.equal(result.decision, "challenge");
  assert.equal(revisions.getCurrent("claim:region-a").record.id, "belief-v1");
  assert.equal(revisions.getCurrent("claim:region-a").status, "challenged");
});

test("three independent verified contradictions append a new version to the shared store", async t => {
  const { cycle, revisions, classification } = await setup(t);
  let result;
  for (let i = 0; i < 3; i += 1) {
    const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    result = cycle.observe({ predictionId: prediction.predictionId, observation: observation(i, false) });
  }
  assert.equal(result.decision, "revised");
  const head = revisions.getCurrent("claim:region-a");
  assert.equal(head.version, 2);
  assert.equal(head.record.metadata.learningState.probability, 0);
  assert.equal(classification.getRecord(head.record.id).status, "validated");
  assert.deepEqual(revisions.listEvents("claim:region-a").map(event => event.eventType), ["bootstrap", "challenge", "revise"]);
});

test("low-quality, unverified, dependent and context-mismatched evidence cannot revise", async t => {
  const { cycle, revisions } = await setup(t);
  const cases = [
    observation(1, false, { quality: 0.4 }),
    observation(2, false, { integrity: "unverified" }),
    observation(3, false, { context: "region-b" }),
    observation(4, false, { lineageId: "lineage-1" })
  ];
  for (const item of cases) {
    const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    assert.equal(cycle.observe({ predictionId: prediction.predictionId, observation: item }).decision, "unresolved");
  }
  assert.equal(revisions.getCurrent("claim:region-a").version, 1);
});

test("consistent observations clear a pending contradiction sequence", async t => {
  const { cycle, revisions } = await setup(t);
  let prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  cycle.observe({ predictionId: prediction.predictionId, observation: observation(1, false) });
  prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const retained = cycle.observe({ predictionId: prediction.predictionId, observation: observation(2, true) });
  assert.equal(retained.decision, "retain");
  prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  cycle.observe({ predictionId: prediction.predictionId, observation: observation(3, false) });
  assert.equal(revisions.getCurrent("claim:region-a").version, 1);
});

test("stale predictions cannot revise a newer current head", async t => {
  const { cycle, revisions } = await setup(t);
  const first = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const stale = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  cycle.observe({ predictionId: first.predictionId, observation: observation(1, false) });
  cycle.observe({ predictionId: stale.predictionId, observation: observation(2, false) });
  const third = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  cycle.observe({ predictionId: third.predictionId, observation: observation(3, false) });
  assert.equal(revisions.getCurrent("claim:region-a").version, 1);
});
