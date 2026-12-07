import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BrainOsKnowledgeRuntime } from "./knowledge-runtime.mjs";

const sourceProvenance = {
  sourceType: "experiment",
  sourceRef: "fixture:p3-4",
  recordedAt: "2026-12-07T21:00:00.000Z"
};
const reviewProvenance = {
  sourceType: "user_input",
  sourceRef: "review:operator-01",
  recordedAt: "2026-12-07T21:05:00.000Z"
};
const records = [
  {
    id: "concept-alpha",
    content: "Alpha knowledge concept",
    kind: "concept",
    status: "observed",
    confidence: 0.9,
    tags: ["alpha"],
    provenance: sourceProvenance,
    evidenceRefs: ["source:alpha"]
  },
  {
    id: "concept-beta",
    content: "Beta related concept",
    kind: "concept",
    status: "observed",
    confidence: 0.9,
    tags: ["beta"],
    provenance: sourceProvenance,
    evidenceRefs: ["source:beta"]
  }
];
const proposedRelation = {
  id: "relation-alpha-beta",
  from: "concept-alpha",
  to: "concept-beta",
  type: "associated_with",
  status: "proposed",
  confidence: 0.55,
  provenance: { ...sourceProvenance, sourceType: "system_inference" },
  evidenceRefs: []
};
const decision = {
  status: "validated",
  confidence: 0.94,
  provenance: reviewProvenance,
  evidenceRefs: ["review:evidence-01", "review:evidence-02"]
};

async function database(t) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-p3-4-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "knowledge.sqlite");
}

test("shared runtime reviews a proposed relation and restores the validated edge", async t => {
  const filePath = await database(t);
  const runtime = await new BrainOsKnowledgeRuntime({ filePath }).open();
  await runtime.ingest({ records, relations: [proposedRelation] });

  const reviewed = await runtime.reviewRelation(proposedRelation.id, decision);
  assert.equal(reviewed.status, "validated");
  assert.equal(reviewed.confidence, 0.94);
  assert.deepEqual(reviewed.provenance, reviewProvenance);
  assert.deepEqual(reviewed.evidenceRefs, decision.evidenceRefs);

  const snapshot = runtime.snapshot();
  assert.equal(snapshot.relations[0].status, "validated");
  const result = runtime.search("Alpha", { relationStatuses: ["validated"] });
  assert.equal(result.directMatches[0].record.id, "concept-alpha");
  assert.equal(result.related[0].record.id, "concept-beta");
  assert.equal(result.related[0].path[0].status, "validated");
  await runtime.close();

  const reopened = await new BrainOsKnowledgeRuntime({ filePath }).open();
  assert.equal(reopened.snapshot().relations[0].status, "validated");
  const afterRestart = reopened.search("Alpha", { relationStatuses: ["validated"] });
  assert.equal(afterRestart.related[0].record.id, "concept-beta");
  await reopened.close();
});

test("shared runtime refuses unsupported review evidence and leaves candidate proposed", async t => {
  const runtime = await new BrainOsKnowledgeRuntime({ filePath: await database(t) }).open();
  await runtime.ingest({ records, relations: [proposedRelation] });
  await assert.rejects(runtime.reviewRelation(proposedRelation.id, {
    ...decision, evidenceRefs: []
  }), /at least one evidence reference/);
  await assert.rejects(runtime.reviewRelation(proposedRelation.id, {
    ...decision,
    provenance: { ...reviewProvenance, sourceType: "system_inference" }
  }), /review provenance/);
  assert.equal(runtime.snapshot().relations[0].status, "proposed");
  await runtime.close();
});

test("shared runtime prevents a second review of a terminal relation", async t => {
  const runtime = await new BrainOsKnowledgeRuntime({ filePath: await database(t) }).open();
  await runtime.ingest({ records, relations: [proposedRelation] });
  await runtime.reviewRelation(proposedRelation.id, decision);
  await assert.rejects(runtime.reviewRelation(proposedRelation.id, {
    ...decision, status: "rejected"
  }), /only proposed/);
  await runtime.close();
});
