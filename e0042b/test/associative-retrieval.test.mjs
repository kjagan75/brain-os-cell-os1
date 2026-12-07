import test from "node:test";
import assert from "node:assert/strict";
import { KnowledgeClassification } from "../src/knowledge-classification.mjs";
import { AssociativeKnowledgeRetriever } from "../src/associative-retrieval.mjs";

const provenance = {
  sourceType: "external_reference",
  sourceRef: "fixture:brain-os-p3",
  recordedAt: "2026-12-07T12:00:00.000Z"
};
const record = (id, content, tags = []) => ({
  id, content, kind: "concept", status: "observed", confidence: 0.8,
  tags, provenance, evidenceRefs: ["fixture:brain-os-p3"]
});
const relation = (id, from, to, type = "associated_with", status = "validated") => ({
  id, from, to, type, status, confidence: 0.9, provenance,
  evidenceRefs: ["fixture:brain-os-p3"]
});

function fixture() {
  const classification = new KnowledgeClassification({
    records: [
      record("k-lambda", "AWS Lambda functions can experience cold starts", ["aws", "performance"]),
      record("k-fargate", "ECS Fargate provides a long-running container execution model", ["aws", "containers"]),
      record("k-latency", "Cold start latency affects request response time", ["latency"]),
      record("k-sybase", "Sybase database migration requires schema and data validation", ["migration", "database"])
    ],
    relations: [
      relation("r-lambda-fargate", "k-lambda", "k-fargate", "associated_with"),
      relation("r-lambda-latency", "k-lambda", "k-latency", "causes"),
      relation("r-latency-sybase", "k-latency", "k-sybase", "derived_from", "proposed")
    ]
  });
  return { classification, retriever: new AssociativeKnowledgeRetriever({ classification }) };
}

test("retrieves direct records by deterministic content-token overlap", () => {
  const { retriever } = fixture();
  const result = retriever.search("Lambda cold starts");
  assert.equal(result.method, "deterministic-token-overlap-and-explicit-relation-traversal");
  assert.equal(result.directMatches[0].record.id, "k-lambda");
  assert.deepEqual(result.directMatches[0].matchedContentTokens, ["lambda", "cold", "starts"]);
});

test("uses tags as a separately reported retrieval signal", () => {
  const { retriever } = fixture();
  const result = retriever.search("containers", { includeRelated: false });
  assert.equal(result.directMatches[0].record.id, "k-fargate");
  assert.deepEqual(result.directMatches[0].matchedTagTokens, ["containers"]);
});

test("expands direct matches through explicit relations and preserves evidence", () => {
  const { retriever } = fixture();
  const result = retriever.search("Lambda cold starts", { maxHops: 2 });
  assert.deepEqual(result.related.map(item => item.record.id), ["k-fargate", "k-latency", "k-sybase"]);
  assert.equal(result.related[2].path.length, 2);
  assert.equal(result.related[2].path[1].status, "proposed");
  assert.deepEqual(result.related[2].path[0].evidenceRefs, ["fixture:brain-os-p3"]);
});

test("can exclude proposed relations and disable graph expansion", () => {
  const { retriever } = fixture();
  const validatedOnly = retriever.search("Lambda cold starts", { maxHops: 2, relationStatuses: ["validated"] });
  assert.deepEqual(validatedOnly.related.map(item => item.record.id), ["k-fargate", "k-latency"]);
  const noExpansion = retriever.search("Lambda cold starts", { includeRelated: false });
  assert.deepEqual(noExpansion.related, []);
});

test("supports Tamil Unicode token retrieval without English-only assumptions", () => {
  const classification = new KnowledgeClassification({
    records: [record("ta-1", "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு", ["திருக்குறள்"])]
  });
  const retriever = new AssociativeKnowledgeRetriever({ classification });
  const result = retriever.search("அகர பகவன்", { includeRelated: false });
  assert.equal(result.directMatches[0].record.id, "ta-1");
  assert.deepEqual(result.directMatches[0].matchedContentTokens, ["அகர", "பகவன்"]);
});

test("rejects empty queries and unsafe option ranges", () => {
  const { retriever } = fixture();
  assert.throws(() => retriever.search("  "), /non-empty/);
  assert.throws(() => retriever.search("!!!"), /searchable token/);
  assert.throws(() => retriever.search("Lambda", { maxHops: 6 }), /maxHops/);
  assert.throws(() => retriever.search("Lambda", { relationStatuses: ["rejected"] }), /relationStatuses/);
});

test("returns stable ordering for equal scores", () => {
  const classification = new KnowledgeClassification({
    records: [record("z", "shared idea"), record("a", "shared idea")]
  });
  const retriever = new AssociativeKnowledgeRetriever({ classification });
  assert.deepEqual(retriever.search("shared").directMatches.map(item => item.record.id), ["a", "z"]);
});
