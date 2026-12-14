import test from "node:test";
import assert from "node:assert/strict";
import {
  KnowledgeClassification, normalizeKnowledgeRecord, normalizeKnowledgeRelation
} from "../src/knowledge-classification.mjs";

const provenance = {
  sourceType: "experiment", sourceRef: "experiment-17",
  recordedAt: "2026-12-07T10:00:00.000Z"
};
const record = (overrides = {}) => ({
  id: "k1", content: "Lambda functions can experience cold starts",
  kind: "observation", status: "observed", confidence: 0.8,
  tags: ["aws", "performance"], provenance, evidenceRefs: ["run-17"], ...overrides
});
const relation = (overrides = {}) => ({
  id: "r1", from: "k1", to: "k2", type: "supports",
  status: "proposed", confidence: 0.7, provenance, evidenceRefs: [], ...overrides
});

test("normalizes a valid knowledge record into the canonical schema", () => {
  const result = normalizeKnowledgeRecord(record({ tags: ["z", "a"] }));
  assert.deepEqual(result.tags, ["a", "z"]);
  assert.equal(result.kind, "observation");
  assert.equal(result.status, "observed");
  assert.equal(result.confidence, 0.8);
});

test("rejects missing and unsupported knowledge classifications", () => {
  assert.throws(() => normalizeKnowledgeRecord(record({ kind: undefined })), /kind/);
  assert.throws(() => normalizeKnowledgeRecord(record({ kind: "unknown" })), /kind/);
  assert.throws(() => normalizeKnowledgeRecord(record({ status: "maybe" })), /status/);
});

test("requires explicit provenance and valid source type", () => {
  assert.throws(() => normalizeKnowledgeRecord(record({ provenance: null })), /provenance/);
  assert.throws(() => normalizeKnowledgeRecord(record({ provenance: { ...provenance, sourceType: "guess" } })), /sourceType/);
  assert.throws(() => normalizeKnowledgeRecord(record({ provenance: { ...provenance, recordedAt: "yesterday" } })), /ISO-8601/);
});

test("requires evidence for validated and refuted knowledge", () => {
  assert.throws(() => normalizeKnowledgeRecord(record({ status: "validated", evidenceRefs: [] })), /requires.*evidence/);
  assert.throws(() => normalizeKnowledgeRecord(record({ status: "refuted", evidenceRefs: [] })), /requires.*evidence/);
  assert.doesNotThrow(() => normalizeKnowledgeRecord(record({ status: "validated", evidenceRefs: ["test-1"] })));
});

test("keeps confidence independent from epistemic status", () => {
  assert.equal(normalizeKnowledgeRecord(record({ status: "validated", confidence: 0.63 })).confidence, 0.63);
  assert.equal(normalizeKnowledgeRecord(record({ status: "hypothesis", confidence: 0.99 })).confidence, 0.99);
});

test("validates confidence, content, IDs, tags and evidence references", () => {
  assert.throws(() => normalizeKnowledgeRecord(record({ confidence: 1.01 })), /confidence/);
  assert.throws(() => normalizeKnowledgeRecord(record({ confidence: NaN })), /confidence/);
  assert.throws(() => normalizeKnowledgeRecord(record({ content: " " })), /content/);
  assert.throws(() => normalizeKnowledgeRecord(record({ id: "" })), /id/);
  assert.throws(() => normalizeKnowledgeRecord(record({ tags: ["same", "same"] })), /duplicates/);
  assert.throws(() => normalizeKnowledgeRecord(record({ evidenceRefs: ["x", "x"] })), /duplicates/);
});

test("normalizes a valid semantic relation", () => {
  const result = normalizeKnowledgeRelation(relation({ status: "validated", evidenceRefs: ["proof-1"] }));
  assert.equal(result.type, "supports");
  assert.deepEqual(result.evidenceRefs, ["proof-1"]);
});

test("rejects invalid relation types, statuses, self-links and missing evidence", () => {
  assert.throws(() => normalizeKnowledgeRelation(relation({ type: "synapse" })), /relation type/);
  assert.throws(() => normalizeKnowledgeRelation(relation({ status: "unknown" })), /relation status/);
  assert.throws(() => normalizeKnowledgeRelation(relation({ to: "k1" })), /self-relations/);
  assert.throws(() => normalizeKnowledgeRelation(relation({ status: "validated" })), /requires.*evidence/);
});

test("rejects duplicate records, duplicate relations and missing endpoints", () => {
  const base = new KnowledgeClassification({ records: [record(), record({ id: "k2" })] });
  assert.throws(() => base.addRecord(record()), /duplicate knowledge/);
  assert.throws(() => base.addRelation(relation({ to: "missing" })), /endpoint/);
  base.addRelation(relation());
  assert.throws(() => base.addRelation(relation()), /duplicate relation/);
});

test("returns deterministic ordering independent of insertion order", () => {
  const a = new KnowledgeClassification({
    records: [record({ id: "z" }), record({ id: "a" })],
    relations: [relation({ id: "z-r", from: "z", to: "a" })]
  });
  const b = new KnowledgeClassification({
    records: [record({ id: "a" }), record({ id: "z" })],
    relations: [relation({ id: "z-r", from: "z", to: "a" })]
  });
  assert.deepEqual(a.snapshot(), b.snapshot());
  assert.deepEqual(a.listRecords().map(x => x.id), ["a", "z"]);
});

test("defensive copies prevent external mutation of internal state", () => {
  const base = new KnowledgeClassification({ records: [record()] });
  const returned = base.getRecord("k1");
  returned.tags.push("corrupted");
  assert.deepEqual(base.getRecord("k1").tags, ["aws", "performance"]);
});

test("queries both incoming and outgoing semantic relations", () => {
  const base = new KnowledgeClassification({
    records: [record({ id: "a" }), record({ id: "b" }), record({ id: "c" })],
    relations: [
      relation({ id: "ab", from: "a", to: "b" }),
      relation({ id: "ca", from: "c", to: "a", type: "derived_from" })
    ]
  });
  assert.deepEqual(base.getRelationsFor("a").map(x => x.id), ["ab", "ca"]);
  assert.throws(() => base.getRelationsFor("missing"), /not found/);
});


const reviewProvenance = {
  sourceType: "user_input", sourceRef: "review:operator-001",
  recordedAt: "2026-12-07T18:10:00.000Z"
};
const reviewDecision = {
  status: "validated", confidence: 0.96,
  provenance: reviewProvenance, evidenceRefs: ["review:evidence-1", "review:evidence-2"]
};

test("proposed relations require an explicit evidence-backed review before validation", () => {
  const classification = new KnowledgeClassification({
    records: [record({ id: "k1" }), record({ id: "k2" })],
    relations: [relation()]
  });
  const reviewed = classification.reviewRelation("r1", reviewDecision);
  assert.equal(reviewed.status, "validated");
  assert.equal(reviewed.confidence, 0.96);
  assert.deepEqual(reviewed.provenance, reviewProvenance);
  assert.deepEqual(reviewed.evidenceRefs, reviewDecision.evidenceRefs);
  assert.equal(classification.getRelation("r1").status, "validated");
});

test("relation review rejects missing evidence, inferred provenance and invalid decisions", () => {
  const classification = new KnowledgeClassification({
    records: [record({ id: "k1" }), record({ id: "k2" })],
    relations: [relation()]
  });
  assert.throws(() => classification.reviewRelation("r1", {
    ...reviewDecision, evidenceRefs: []
  }), /at least one evidence reference/);
  assert.throws(() => classification.reviewRelation("r1", {
    ...reviewDecision,
    provenance: { ...reviewProvenance, sourceType: "system_inference" }
  }), /review provenance/);
  assert.throws(() => classification.reviewRelation("r1", {
    ...reviewDecision, status: "proposed"
  }), /validated or rejected/);
  assert.equal(classification.getRelation("r1").status, "proposed");
});

test("only proposed relations can be reviewed and relation IDs must exist", () => {
  const classification = new KnowledgeClassification({
    records: [record({ id: "k1" }), record({ id: "k2" })],
    relations: [relation({ status: "validated", evidenceRefs: ["proof"] })]
  });
  assert.throws(() => classification.reviewRelation("r1", reviewDecision), /only proposed/);
  assert.throws(() => classification.reviewRelation("missing", reviewDecision), /not found/);
});
