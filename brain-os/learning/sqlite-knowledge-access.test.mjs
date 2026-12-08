import test from "node:test";
import assert from "node:assert/strict";
import { createSqliteBrainOsKnowledgeAccess } from "./sqlite-knowledge-access.mjs";

function createMemoryStore() {
  const records = [];
  const relations = [];
  return {
    records,
    list: () => structuredClone(records),
    listRelations: () => structuredClone(relations),
    add: async input => {
      if (records.some(record => record.id === input.id)) throw new Error("duplicate knowledge id");
      const record = { ...structuredClone(input), createdAt: new Date().toISOString() };
      records.push(record);
      return structuredClone(record);
    },
    close: async () => {}
  };
}

test("E004.1P retention and P3 retrieval reuse a stored answer on a later request", async () => {
  const store = createMemoryStore();
  const access = createSqliteBrainOsKnowledgeAccess({ openStore: async () => store });
  const candidate = {
    id: "qwen-answer-1",
    content: JSON.stringify({
      query: "What is on-demand learning?",
      answer: "BRAIN-OS checks its own knowledge before requesting missing information.",
      provider: "qwen",
      model: "qwen-test"
    }),
    kind: "hypothesis",
    status: "hypothesis",
    confidence: 0.35,
    tags: ["external-model", "qwen"],
    provenance: {
      sourceType: "external_reference",
      sourceRef: "qwen:qwen-test:req-1",
      recordedAt: "2026-12-08T12:00:00.000Z"
    },
    evidenceRefs: []
  };

  const retained = await access.retainInBrainOs(candidate);
  const retrieved = await access.retrieveFromBrainOs({ query: "What is on-demand learning?" });
  assert.equal(retained.stored, true);
  assert.equal(retained.store, "E004.1P");
  assert.equal(retrieved.sufficient, true);
  assert.equal(retrieved.answer, "BRAIN-OS checks its own knowledge before requesting missing information.");
  assert.equal(retrieved.epistemicStatus, "hypothesis");
});

test("P3 retrieval supplies related BRAIN-OS knowledge as context on a non-exact miss", async () => {
  const store = createMemoryStore();
  const access = createSqliteBrainOsKnowledgeAccess({ openStore: async () => store });
  await access.retainInBrainOs({
    id: "qwen-answer-2",
    content: JSON.stringify({
      query: "What is on-demand learning?",
      answer: "It retrieves missing knowledge from an external provider and retains reviewed results."
    }),
    kind: "hypothesis",
    status: "hypothesis",
    confidence: 0.35,
    tags: ["learning", "external-model"],
    provenance: {
      sourceType: "external_reference",
      sourceRef: "qwen:qwen-test:req-2",
      recordedAt: "2026-12-08T12:00:00.000Z"
    },
    evidenceRefs: []
  });

  const result = await access.retrieveFromBrainOs({ query: "Explain external model learning" });
  assert.equal(result.sufficient, false);
  assert.ok(result.relevantContext);
  assert.ok(result.retrieval.directMatches >= 0);
});
