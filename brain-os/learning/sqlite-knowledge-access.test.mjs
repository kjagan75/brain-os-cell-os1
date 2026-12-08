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

test("only evidence-validated exact knowledge is sufficient for direct reuse", async () => {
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
    status: "validated",
    confidence: 0.95,
    tags: ["external-model", "qwen"],
    provenance: {
      sourceType: "external_reference",
      sourceRef: "qwen:qwen-test:req-1",
      recordedAt: "2026-12-08T12:00:00.000Z"
    },
    evidenceRefs: ["test:evidence:exact-answer"]
  };

  const retained = await access.retainInBrainOs(candidate);
  const retrieved = await access.retrieveFromBrainOs({ query: "What is on-demand learning?" });
  assert.equal(retained.stored, true);
  assert.equal(retained.store, "E004.1P");
  assert.equal(retrieved.sufficient, true);
  assert.equal(retrieved.answer, "BRAIN-OS checks its own knowledge before requesting missing information.");
  assert.equal(retrieved.epistemicStatus, "validated");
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


test("unverified hypotheses are retained but are not sufficient answers", async () => {
  const store = createMemoryStore();
  const access = createSqliteBrainOsKnowledgeAccess({ openStore: async () => store });
  const taskContext = { domain: "translation", inputText: "example", allowRelatedContext: false };
  await access.retainInBrainOs({
    id: "hypothesis-translation",
    content: JSON.stringify({ query: "translate example", answer: "unverified candidate", taskContext }),
    kind: "hypothesis",
    status: "hypothesis",
    confidence: 0.35,
    tags: ["external-model"],
    provenance: { sourceType: "external_reference", sourceRef: "qwen:test:req-hypothesis", recordedAt: "2026-12-08T12:00:00.000Z" },
    evidenceRefs: [],
    taskContext
  });
  const result = await access.retrieveFromBrainOs({ query: "translate example", taskContext });
  assert.equal(result.sufficient, false);
  assert.equal(result.relevantContext, null);
});

test("translation task identity prevents similar inputs from sharing answers or context", async () => {
  const store = createMemoryStore();
  const access = createSqliteBrainOsKnowledgeAccess({ openStore: async () => store });
  const firstTask = { domain: "translation", inputText: "source A", allowRelatedContext: false };
  await access.retainInBrainOs({
    id: "translation-a",
    content: JSON.stringify({ query: "shared translation prompt", answer: "answer for A", taskContext: firstTask }),
    kind: "hypothesis",
    status: "hypothesis",
    confidence: 0.35,
    tags: ["external-model"],
    provenance: { sourceType: "external_reference", sourceRef: "qwen:test:req-a", recordedAt: "2026-12-08T12:00:00.000Z" },
    evidenceRefs: [],
    taskContext: firstTask
  });
  const result = await access.retrieveFromBrainOs({
    query: "shared translation prompt",
    taskContext: { domain: "translation", inputText: "source B", allowRelatedContext: false }
  });
  assert.equal(result.sufficient, false);
  assert.equal(result.relevantContext, null);
});
