import test from "node:test";
import assert from "node:assert/strict";
import { KnowledgeClassification } from "../src/knowledge-classification.mjs";
import { AssociativeKnowledgeRetriever } from "../src/associative-retrieval.mjs";
import { KnowledgeRelationCandidateGenerator } from "../src/relation-candidate-generator.mjs";

const provenance = {
  sourceType: "external_reference",
  sourceRef: "fixture:p3-2",
  recordedAt: "2026-12-07T12:00:00.000Z"
};
const record = (id, content, tags, status = "observed") => ({
  id, content, kind: "concept", status, confidence: 0.8,
  tags, provenance, evidenceRefs: ["source:" + id]
});
const relation = (id, from, to, status = "validated") => ({
  id, from, to, type: "associated_with", status, confidence: 0.9,
  provenance, evidenceRefs: ["source:" + from, "source:" + to]
});
const fixedClock = () => new Date("2026-12-07T18:00:00.000Z");

function fixture(relations = []) {
  const classification = new KnowledgeClassification({
    records: [
      record("lambda", "AWS Lambda cold start latency", ["aws", "compute", "latency"]),
      record("fargate", "ECS Fargate container execution latency", ["aws", "compute", "containers"]),
      record("kural", "Thirukkural Tamil couplet meaning", ["tamil", "literature"]),
      record("refuted", "AWS compute latency cold start", ["aws", "compute"], "refuted"),
      record("superseded", "AWS compute latency old note", ["aws", "compute"], "superseded")
    ],
    relations
  });
  return classification;
}

test("discovers reviewable candidates from shared tags and lexical overlap", () => {
  const classification = fixture();
  const generator = new KnowledgeRelationCandidateGenerator({ classification, clock: fixedClock });
  const candidates = generator.discover();
  assert.equal(candidates.length, 1);
  const candidate = candidates[0];
  assert.equal(candidate.from, "fargate");
  assert.equal(candidate.to, "lambda");
  assert.equal(candidate.type, "associated_with");
  assert.equal(candidate.status, "proposed");
  assert.ok(candidate.confidence >= 0.4 && candidate.confidence <= 0.79);
  assert.deepEqual(candidate.signals.sharedTags, ["aws", "compute"]);
  assert.deepEqual(candidate.signals.sharedTokens, ["latency"]);
  assert.deepEqual(candidate.evidenceRefs, ["source:fargate", "source:lambda"]);
  assert.equal(candidate.provenance.sourceType, "system_inference");
  assert.equal(candidate.provenance.sourceRef, "brain-os:relation-candidate-generator:v1");
  assert.equal(candidate.provenance.recordedAt, "2026-12-07T18:00:00.000Z");
  assert.equal(classification.relationCount, 0, "discovery must not mutate or validate the knowledge graph");
});

test("candidate IDs and ordering are deterministic", () => {
  const classification = fixture();
  const first = new KnowledgeRelationCandidateGenerator({ classification, clock: fixedClock }).discover();
  const second = new KnowledgeRelationCandidateGenerator({ classification, clock: fixedClock }).discover();
  assert.deepEqual(first, second);
});

test("existing associations are not proposed again, including rejected associations", () => {
  const classification = fixture([relation("already-reviewed", "lambda", "fargate", "rejected")]);
  const candidates = new KnowledgeRelationCandidateGenerator({ classification, clock: fixedClock }).discover();
  assert.deepEqual(candidates, []);
});

test("candidates can be explicitly accepted into the shared graph and retrieved", () => {
  const classification = fixture();
  const generator = new KnowledgeRelationCandidateGenerator({ classification, clock: fixedClock });
  const [candidate] = generator.discover();
  const stored = classification.addRelation(candidate);
  assert.equal(stored.status, "proposed");
  const result = new AssociativeKnowledgeRetriever({ classification }).search("AWS Lambda", {
    relationStatuses: ["proposed"]
  });
  assert.equal(result.directMatches[0].record.id, "lambda");
  assert.equal(result.related[0].record.id, "fargate");
  assert.equal(result.related[0].path[0].id, candidate.id);
});

test("supports token-only matches when the configured token threshold is met", () => {
  const classification = new KnowledgeClassification({
    records: [
      record("a", "Tamil grammar case endings", []),
      record("b", "Tamil grammar word forms", [])
    ]
  });
  const candidates = new KnowledgeRelationCandidateGenerator({ classification, clock: fixedClock })
    .discover({ minSharedTags: 0, minSharedTokens: 2, minScore: 0 });
  assert.equal(candidates.length, 1);
  assert.deepEqual(candidates[0].signals.sharedTokens, ["grammar", "tamil"]);
});

test("validates thresholds and injected clock", () => {
  const classification = fixture();
  const generator = new KnowledgeRelationCandidateGenerator({ classification, clock: fixedClock });
  assert.throws(() => generator.discover({ minSharedTags: 0, minSharedTokens: 0 }), /at least one/);
  assert.throws(() => generator.discover({ minScore: 2 }), /minScore/);
  assert.throws(() => generator.discover({ limit: 0 }), /limit/);
  const invalidClock = new KnowledgeRelationCandidateGenerator({ classification, clock: () => "not a date" });
  assert.throws(() => invalidClock.discover(), /valid Date/);
});
