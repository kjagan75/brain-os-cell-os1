import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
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


test("scoped retrieval isolates identical questions across principals and applications", async () => {
  const store = createMemoryStore();
  const access = createSqliteBrainOsKnowledgeAccess({ openStore: async () => store });
  const sharedQuery = "What is the shared cognitive runtime?";
  const taskContext = { taskType: "answer-question", expectedOutput: null, contextRef: null };
  const makeCandidate = (id, scope, answer) => ({
    id,
    content: JSON.stringify({ query: sharedQuery, answer, taskContext }),
    kind: "hypothesis",
    status: "validated",
    confidence: 0.95,
    tags: ["scope-test"],
    provenance: { sourceType: "experiment", sourceRef: "test:" + id, recordedAt: "2026-12-08T12:00:00.000Z" },
    evidenceRefs: ["evidence:" + id],
    taskContext,
    scope
  });
  const scopeA = { applicationId: "chat", principalId: "user-a", partitionId: "private-a" };
  const scopeB = { applicationId: "chat", principalId: "user-b", partitionId: "private-b" };
  const scopeC = { applicationId: "thirukkural", principalId: "user-a", partitionId: "private-a" };
  await access.retainInBrainOs(makeCandidate("scope-a", scopeA, "Answer A"));
  await access.retainInBrainOs(makeCandidate("scope-b", scopeB, "Answer B"));
  await access.retainInBrainOs(makeCandidate("scope-c", scopeC, "Answer C"));

  const a = await access.retrieveFromBrainOs({ query: sharedQuery, taskContext, scope: scopeA });
  const b = await access.retrieveFromBrainOs({ query: sharedQuery, taskContext, scope: scopeB });
  const c = await access.retrieveFromBrainOs({ query: sharedQuery, taskContext, scope: scopeC });
  assert.equal(a.answer, "Answer A");
  assert.equal(b.answer, "Answer B");
  assert.equal(c.answer, "Answer C");
  assert.notEqual(a.knowledgeRef, b.knowledgeRef);
  assert.notEqual(a.knowledgeRef, c.knowledgeRef);
});

test("scoped retrieval does not expose legacy unscoped knowledge", async () => {
  const store = createMemoryStore();
  const access = createSqliteBrainOsKnowledgeAccess({ openStore: async () => store });
  await access.retainInBrainOs({
    id: "legacy-unscoped",
    content: JSON.stringify({ query: "legacy question", answer: "legacy answer" }),
    kind: "hypothesis", status: "validated", confidence: 0.95,
    tags: ["legacy"],
    provenance: { sourceType: "experiment", sourceRef: "test:legacy", recordedAt: "2026-12-08T12:00:00.000Z" },
    evidenceRefs: ["evidence:legacy"]
  });
  const result = await access.retrieveFromBrainOs({
    query: "legacy question",
    scope: { applicationId: "chat", principalId: "user-a", partitionId: "private-a" }
  });
  assert.equal(result.sufficient, false);
  assert.equal(result.knowledgeRef, undefined);
});


test("real E004.1P SQLite store persists and isolates scoped knowledge across reopen", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-a02-"));
  const filePath = join(directory, "knowledge.sqlite");
  const openStore = () => new SqliteKnowledgeStore({ filePath }).open();
  const access = createSqliteBrainOsKnowledgeAccess({ openStore });
  const taskContext = { taskType: "answer-question", expectedOutput: null, contextRef: null };
  const makeRecord = (id, scope, answer) => ({
    id,
    content: JSON.stringify({ query: "What is BRAIN-OS?", answer, taskContext }),
    kind: "hypothesis", status: "validated", confidence: 0.95,
    tags: ["a02-sqlite-integration"],
    provenance: { sourceType: "experiment", sourceRef: "test:" + id, recordedAt: "2026-12-08T12:00:00.000Z" },
    evidenceRefs: ["evidence:" + id], taskContext, scope
  });
  const scopeA = { applicationId: "chat", principalId: "alice", partitionId: "alice-private" };
  const scopeB = { applicationId: "chat", principalId: "bob", partitionId: "bob-private" };
  try {
    await access.retainInBrainOs(makeRecord("alice-k", scopeA, "Alice's scoped answer"));
    await access.retainInBrainOs(makeRecord("bob-k", scopeB, "Bob's scoped answer"));
    const alice = await access.retrieveFromBrainOs({ query: "What is BRAIN-OS?", taskContext, scope: scopeA });
    const bob = await access.retrieveFromBrainOs({ query: "What is BRAIN-OS?", taskContext, scope: scopeB });
    assert.equal(alice.answer, "Alice's scoped answer");
    assert.equal(bob.answer, "Bob's scoped answer");
    assert.equal(alice.knowledgeRef, "alice-k");
    assert.equal(bob.knowledgeRef, "bob-k");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("validated knowledge cannot be retained without evidence references", async () => {
  const store = createMemoryStore();
  const access = createSqliteBrainOsKnowledgeAccess({ openStore: async () => store });
  await assert.rejects(() => access.retainInBrainOs({
    id: "invalid-validated-no-evidence",
    content: JSON.stringify({ query: "question", answer: "unsupported" }),
    kind: "hypothesis", status: "validated", confidence: 0.99,
    tags: ["security-test"],
    provenance: { sourceType: "external_reference", sourceRef: "provider:qwen", recordedAt: "2026-12-08T12:00:00.000Z" },
    evidenceRefs: []
  }), /requires independent evidence references/);
  assert.equal(store.records.length, 0);
});

test("validated knowledge below confidence threshold cannot be retained", async () => {
  const store = createMemoryStore();
  const access = createSqliteBrainOsKnowledgeAccess({ openStore: async () => store });
  await assert.rejects(() => access.retainInBrainOs({
    id: "invalid-validated-low-confidence",
    content: JSON.stringify({ query: "question", answer: "weak support" }),
    kind: "hypothesis", status: "validated", confidence: 0.79,
    tags: ["security-test"],
    provenance: { sourceType: "external_reference", sourceRef: "provider:qwen", recordedAt: "2026-12-08T12:00:00.000Z" },
    evidenceRefs: ["source:one"]
  }), /confidence of at least 0.8/);
  assert.equal(store.records.length, 0);
});

test("legacy validated records without evidence references are not reused as answers", async () => {
  const store = createMemoryStore();
  store.records.push({
    id: "legacy-unsubstantiated",
    content: JSON.stringify({ query: "legacy question", answer: "unsubstantiated legacy answer" }),
    metadata: {
      kind: "hypothesis", status: "validated", confidence: 0.99,
      tags: ["legacy"],
      provenance: { sourceType: "external_reference", sourceRef: "provider:qwen", recordedAt: "2026-12-08T12:00:00.000Z" },
      evidenceRefs: []
    }
  });
  const access = createSqliteBrainOsKnowledgeAccess({ openStore: async () => store });
  const result = await access.retrieveFromBrainOs({ query: "legacy question" });
  assert.equal(result.sufficient, false);
  assert.equal(result.answer, undefined);
});

test("system inference cannot be retained as independently validated memory", async () => {
  const store = createMemoryStore();
  const access = createSqliteBrainOsKnowledgeAccess({ openStore: async () => store });
  await assert.rejects(() => access.retainInBrainOs({
    id: "invalid-system-inference",
    content: JSON.stringify({ query: "question", answer: "inference" }),
    kind: "hypothesis", status: "validated", confidence: 0.99,
    tags: ["security-test"],
    provenance: { sourceType: "system_inference", sourceRef: "native:deduction", recordedAt: "2026-12-08T12:00:00.000Z" },
    evidenceRefs: ["source:one"]
  }), /system inference cannot be stored/);
  assert.equal(store.records.length, 0);
});
