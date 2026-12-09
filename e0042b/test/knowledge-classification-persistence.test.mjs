import test from "node:test";
import assert from "node:assert/strict";
import {
  KnowledgeClassification, knowledgeClassificationMetadata,
  restoreKnowledgeClassification
} from "../src/knowledge-classification.mjs";

const record = {
  id: "persisted-1",
  content: "A verified observation",
  kind: "observation",
  status: "validated",
  confidence: 0.91,
  tags: ["e005", "persistence"],
  provenance: {
    sourceType: "experiment",
    sourceRef: "test-run-1",
    recordedAt: "2026-12-09T08:00:00.000Z"
  },
  evidenceRefs: ["evidence-1"]
};

function storeFor(rows, relations = []) {
  return {
    list: () => structuredClone(rows),
    listRelations: () => structuredClone(relations)
  };
}

test("classification projection round-trips all epistemic fields from shared records", () => {
  const metadata = { classification: knowledgeClassificationMetadata(record) };
  const restored = restoreKnowledgeClassification(storeFor([{
    id: record.id, content: record.content, metadata
  }]));
  assert.deepEqual(restored.getRecord(record.id), record);
  assert.equal(restored.snapshot().schemaVersion, 1);
});

test("restoration skips legacy generic rows without fabricating classification", () => {
  const restored = restoreKnowledgeClassification(storeFor([
    {
      id: record.id, content: record.content,
      metadata: { classification: knowledgeClassificationMetadata(record) }
    },
    {
      id: "legacy-generic", content: "An older shared knowledge row",
      metadata: { learningState: { probability: 0.7 } }
    }
  ]));
  assert.deepEqual(restored.listRecords(), [record]);
  assert.equal(restored.recordCount, 1);
});

test("restoration fails closed for unsupported classification envelopes", () => {
  assert.throws(() => restoreKnowledgeClassification(storeFor([{
    id: record.id, content: record.content,
    metadata: { classification: { schemaVersion: 99, record } }
  }])), /unsupported classification projection/);
});

test("restoration fails closed when a semantic relation points to a legacy generic row", () => {
  const relation = {
    id: "relation-legacy", from: record.id, to: "legacy-generic",
    type: "supports", status: "proposed", confidence: 0.7,
    provenance: record.provenance, evidenceRefs: []
  };
  assert.throws(() => restoreKnowledgeClassification(storeFor([
    {
      id: record.id, content: record.content,
      metadata: { classification: knowledgeClassificationMetadata(record) }
    },
    { id: "legacy-generic", content: "Legacy row", metadata: {} }
  ], [relation])), /relation references a record without a supported classification projection/);
});

test("restoration rejects projection identity mismatches and invalid epistemic data", () => {
  const projection = knowledgeClassificationMetadata(record);
  assert.throws(() => restoreKnowledgeClassification(storeFor([{
    id: "different-id", content: record.content, metadata: { classification: projection }
  }])), /does not match/);
  const invalid = structuredClone(projection);
  invalid.record.confidence = 1.5;
  assert.throws(() => restoreKnowledgeClassification(storeFor([{
    id: record.id, content: record.content, metadata: { classification: invalid }
  }])), /confidence/);
});

test("restoration revalidates semantic relations against restored endpoints", () => {
  const second = { ...record, id: "persisted-2", content: "A second verified observation" };
  const relation = {
    id: "relation-1", from: record.id, to: second.id, type: "supports",
    status: "validated", confidence: 0.9,
    provenance: record.provenance, evidenceRefs: ["relation-evidence"]
  };
  const rows = [record, second].map(item => ({
    id: item.id, content: item.content,
    metadata: { classification: knowledgeClassificationMetadata(item) }
  }));
  const restored = restoreKnowledgeClassification(storeFor(rows, [relation]));
  assert.deepEqual(restored.getRelation(relation.id), relation);
  assert.equal(restored.relationCount, 1);
});
