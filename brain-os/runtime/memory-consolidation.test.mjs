import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import {
  analyzeMemoryConsolidation,
  createMemoryConsolidationAnalyzer,
  rankRelevantMemory
} from "./memory-consolidation.mjs";

const asOf = "2026-12-10T12:00:00.000Z";
const provenance = (sourceRef, recordedAt = "2026-12-09T12:00:00.000Z") => ({
  sourceType: "experiment", sourceRef, recordedAt
});
const record = (id, content, overrides = {}) => ({
  id, content, kind: "observation", status: "observed", confidence: 0.8,
  tags: ["leaf", "photosynthesis"], provenance: provenance("fixture:" + id),
  evidenceRefs: ["fixture:evidence:" + id], ...overrides
});
const relation = (id, from, to, overrides = {}) => ({
  id, from, to, type: "contradicts", status: "proposed", confidence: 0.7,
  provenance: provenance("fixture:" + id), evidenceRefs: [], ...overrides
});

test("detects near-duplicate candidates without merging or changing records", () => {
  const records = [
    record("a", "Chlorophyll absorbs light energy during photosynthesis"),
    record("b", "Chlorophyll absorbs light energy during photosynthesis process"),
    record("c", "The water cycle moves water through evaporation")
  ];
  const report = analyzeMemoryConsolidation({ records, asOf, duplicateThreshold: 0.75 });
  assert.equal(report.duplicateCandidates.length, 1);
  assert.deepEqual(report.duplicateCandidates[0].recordIds, ["a", "b"]);
  assert.equal(report.writesPerformed, 0);
  assert.equal(report.automaticMerges, 0);
  assert.equal(report.automaticStatusChanges, 0);
  assert.equal(records[0].status, "observed");
});

test("groups repeated event and observation tags as reviewable patterns", () => {
  const records = [
    record("event-1", "Leaf sample collected", { kind: "event", tags: ["lab", "leaf"] }),
    record("event-2", "Second leaf sample collected", { kind: "observation", tags: ["lab", "leaf"] }),
    record("concept-1", "Leaf structure", { kind: "concept", tags: ["lab", "leaf"] })
  ];
  const report = analyzeMemoryConsolidation({ records, asOf });
  assert.equal(report.recurringPatterns.length, 1);
  assert.deepEqual(report.recurringPatterns[0].recordIds, ["event-1", "event-2"]);
  assert.equal(report.recurringPatterns[0].suggestedRelation, "associated_with");
});

test("surfaces explicit proposed and validated contradictions without resolving them", () => {
  const records = [
    record("a", "Photosynthesis requires light", { kind: "rule" }),
    record("b", "Photosynthesis can proceed without light", { kind: "hypothesis" })
  ];
  const relations = [
    relation("r-proposed", "a", "b"),
    relation("r-validated", "a", "b", { id: "r-validated", status: "validated", evidenceRefs: ["review:evidence"] })
  ];
  const report = analyzeMemoryConsolidation({ records, relations, asOf });
  assert.deepEqual(report.conflicts.map(item => item.status), ["proposed", "validated"]);
  assert.equal(report.conflicts[0].reviewRequired, true);
});

test("flags old memories for freshness review but never marks them stale or invalid", () => {
  const records = [
    record("old", "Old observation", { provenance: provenance("old", "2025-01-01T00:00:00.000Z") }),
    record("recent", "Recent observation")
  ];
  const report = analyzeMemoryConsolidation({ records, asOf, staleAfterDays: 180 });
  assert.deepEqual(report.staleCandidates.map(item => item.recordId), ["old"]);
  assert.equal(report.staleCandidates[0].action, "review_freshness");
  assert.equal(records[0].status, "observed");
});

test("relevance ranking is explainable, deterministic and does not hide refuted memories", () => {
  const records = [
    record("validated", "Chlorophyll absorbs light", { kind: "concept", status: "validated", confidence: 0.9, provenance: provenance("v", "2026-12-09T12:00:00.000Z") }),
    record("refuted", "Chlorophyll absorbs light", { kind: "hypothesis", status: "refuted", confidence: 1, provenance: provenance("r", "2026-12-09T12:00:00.000Z") }),
    record("unrelated", "Water evaporates from oceans")
  ];
  const ranked = rankRelevantMemory(records, "chlorophyll light", { asOf, limit: 5 });
  assert.deepEqual(ranked.map(item => item.record.id), ["validated", "refuted"]);
  assert.ok(ranked[0].score > ranked[1].score);
  assert.deepEqual(ranked[0].components.matchedContentTokens, ["chlorophyll", "light"]);
});

test("SQLite adapter reports snapshot revision and performs no writes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-memory-consolidation-"));
  const filePath = join(directory, "memory.sqlite");
  let store;
  try {
    store = await new SqliteKnowledgeStore({ filePath }).open();
    await store.addMany([
      { id: "a", content: "Repeated leaf observation", createdAt: asOf, metadata: { ...record("a", "Repeated leaf observation") } },
      { id: "b", content: "Repeated leaf observation", createdAt: asOf, metadata: { ...record("b", "Repeated leaf observation") } }
    ]);
    const before = store.revision;
    const analyze = createMemoryConsolidationAnalyzer({ store });
    const report = await analyze({ asOf, duplicateThreshold: 0.8 });
    assert.equal(report.storeRevision, before);
    assert.equal(report.duplicateCandidates.length, 1);
    assert.equal(store.revision, before);
  } finally {
    if (store) await store.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects unbounded scans, invalid dates, duplicate IDs and invalid relation endpoints", () => {
  assert.throws(() => analyzeMemoryConsolidation({ records: [], asOf: "yesterday" }), /ISO-8601/);
  assert.throws(() => analyzeMemoryConsolidation({ records: [], asOf, staleAfterDays: 0 }), /staleAfterDays/);
  assert.throws(() => analyzeMemoryConsolidation({ records: [], asOf, duplicateThreshold: 0.2 }), /duplicateThreshold/);
  assert.throws(() => analyzeMemoryConsolidation({ records: [record("a", "A"), record("a", "B")], asOf }), /duplicate knowledge/);
  assert.throws(() => analyzeMemoryConsolidation({ records: [record("a", "A")], relations: [relation("r", "a", "missing")], asOf }), /endpoint/);
  assert.throws(() => analyzeMemoryConsolidation({ records: Array(2001).fill(record("x", "content")), asOf }), /at most 2000/);
});

test("validates the shared store adapter and relevance query", () => {
  assert.throws(() => createMemoryConsolidationAnalyzer({ store: { list() {} } }), /listRelations/);
  assert.throws(() => rankRelevantMemory([], "!!!", { asOf }), /searchable text/);
});
