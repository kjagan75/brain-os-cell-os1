import test from "node:test";
import assert from "node:assert/strict";
import { KnowledgeClassification } from "../src/knowledge-classification.mjs";
import { AssociativeKnowledgeRetriever } from "../src/associative-retrieval.mjs";

const source = {
  sourceType: "system_inference",
  sourceRef: "brain-os:relation-candidate-generator:v1",
  recordedAt: "2026-12-07T18:00:00.000Z"
};
const reviewSource = {
  sourceType: "user_input",
  sourceRef: "review:human-check-001",
  recordedAt: "2026-12-07T18:10:00.000Z"
};
const record = id => ({
  id, content: id === "a" ? "AWS Lambda" : "Fargate containers",
  kind: "concept", status: "observed", confidence: 0.8, tags: ["aws"],
  provenance: { sourceType: "external_reference", sourceRef: "source:" + id, recordedAt: "2026-12-07T12:00:00.000Z" },
  evidenceRefs: ["source:" + id]
});
const proposed = {
  id: "relation-a-b", from: "a", to: "b", type: "associated_with",
  status: "proposed", confidence: 0.61, provenance: source,
  evidenceRefs: ["source:a", "source:b"]
};

function fixture() {
  return new KnowledgeClassification({ records: [record("a"), record("b")], relations: [proposed] });
}

test("a proposed relation can be validated with explicit review evidence", () => {
  const classification = fixture();
  const reviewed = classification.reviewRelation(proposed.id, {
    status: "validated",
    confidence: 0.94,
    provenance: reviewSource,
    evidenceRefs: ["review:evidence-1", "review:evidence-2"]
  });
  assert.equal(reviewed.status, "validated");
  assert.equal(reviewed.confidence, 0.94);
  assert.deepEqual(reviewed.provenance, reviewSource);
  assert.deepEqual(reviewed.evidenceRefs, ["review:evidence-1", "review:evidence-2"]);
  assert.deepEqual(classification.getRelation(proposed.id), reviewed);

  const result = new AssociativeKnowledgeRetriever({ classification }).search("Lambda", {
    relationStatuses: ["validated"]
  });
  assert.equal(result.related[0].record.id, "b");
});

test("a proposed relation can be explicitly rejected and is not retrieved as validated", () => {
  const classification = fixture();
  const reviewed = classification.reviewRelation(proposed.id, {
    status: "rejected",
    confidence: 0.98,
    provenance: reviewSource,
    evidenceRefs: ["review:rejection-reason-1"]
  });
  assert.equal(reviewed.status, "rejected");
  assert.deepEqual(classification.getRelation(proposed.id), reviewed);
  const result = new AssociativeKnowledgeRetriever({ classification }).search("Lambda", {
    relationStatuses: ["validated"]
  });
  assert.deepEqual(result.related, []);
});

test("review requires evidence and non-inferred review provenance", () => {
  const classification = fixture();
  assert.throws(() => classification.reviewRelation(proposed.id, {
    status: "validated", confidence: 0.9, provenance: reviewSource, evidenceRefs: []
  }), /at least one evidence reference/);
  assert.throws(() => classification.reviewRelation(proposed.id, {
    status: "validated", confidence: 0.9, provenance: source, evidenceRefs: ["evidence:1"]
  }), /review provenance/);
  assert.equal(classification.getRelation(proposed.id).status, "proposed");
});

test("only proposed relations can be reviewed and confidence is bounded", () => {
  const classification = fixture();
  assert.throws(() => classification.reviewRelation("missing", {
    status: "rejected", confidence: 0.9, provenance: reviewSource, evidenceRefs: ["evidence:1"]
  }), /not found/);
  assert.throws(() => classification.reviewRelation(proposed.id, {
    status: "validated", confidence: 1.2, provenance: reviewSource, evidenceRefs: ["evidence:1"]
  }), /confidence/);
  classification.reviewRelation(proposed.id, {
    status: "validated", confidence: 0.9, provenance: reviewSource, evidenceRefs: ["evidence:1"]
  });
  assert.throws(() => classification.reviewRelation(proposed.id, {
    status: "rejected", confidence: 0.9, provenance: reviewSource, evidenceRefs: ["evidence:2"]
  }), /only proposed/);
});
