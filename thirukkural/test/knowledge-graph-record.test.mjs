import test from "node:test";
import assert from "node:assert/strict";
import {
  normaliseKnowledgeGraphEdge,
  normaliseKnowledgeGraphNode,
  validateKnowledgeGraphEdge,
  validateKnowledgeGraphNode
} from "../src/knowledge-graph-record.mjs";

const provenance = {
  sourceId: "fixture:reviewed-seed",
  sourceType: "reviewed-corpus",
  locator: "fixture-001",
  licence: "CC0-1.0",
  recordedAt: "2026-12-07T18:00:00.000Z"
};

const node = {
  schemaVersion: 1,
  id: "concept:tree",
  kind: "concept",
  content: "A perennial woody plant with an elongated stem.",
  language: undefined,
  metadata: { domain: "general-vocabulary" },
  reviewStatus: "approved",
  confidence: 0.98,
  evidenceRefs: ["fixture:reviewed-seed#tree"],
  provenance
};

const edge = {
  schemaVersion: 1,
  id: "edge:ta-maram-expresses-tree",
  from: "lexeme:ta:maram",
  to: "concept:tree",
  type: "EXPRESSES_CONCEPT",
  status: "validated",
  confidence: 0.95,
  context: "basic vocabulary",
  register: "modern",
  evidenceRefs: ["fixture:reviewed-seed#maram"],
  provenance
};

test("accepts an evidence-backed language-neutral concept node", () => {
  assert.deepEqual(validateKnowledgeGraphNode(node), { valid: true, errors: [] });
  assert.equal(normaliseKnowledgeGraphNode(node).kind, "concept");
});

test("accepts a typed, evidence-backed concept relationship", () => {
  assert.deepEqual(validateKnowledgeGraphEdge(edge), { valid: true, errors: [] });
  assert.equal(normaliseKnowledgeGraphEdge(edge).type, "EXPRESSES_CONCEPT");
});

test("rejects validated graph edges without evidence and rejects self-edges", () => {
  assert.equal(validateKnowledgeGraphEdge({ ...edge, evidenceRefs: [] }).valid, false);
  assert.equal(validateKnowledgeGraphEdge({ ...edge, to: edge.from }).valid, false);
});

test("supports future language tags on lexical graph nodes", () => {
  const lexical = {
    ...node,
    id: "lexeme:hi-IN:ped",
    kind: "lexeme",
    language: "hi-IN",
    content: "पेड़",
    reviewStatus: "reviewed"
  };
  assert.equal(normaliseKnowledgeGraphNode(lexical).language, "hi-IN");
});
