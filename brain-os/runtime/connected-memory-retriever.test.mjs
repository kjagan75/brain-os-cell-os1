import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { createGoalTask } from "./goal-task.mjs";
import { runCognitiveCycle } from "./cognitive-cycle.mjs";
import { createConnectedMemoryRetriever } from "./connected-memory-retriever.mjs";

const recordedAt = "2026-12-10T12:00:00.000Z";
const provenance = { sourceType: "experiment", sourceRef: "fixture:connected-memory", recordedAt };
const records = [
  { id: "episode-photosynthesis", content: "A classroom observation recorded photosynthesis in a leaf sample", metadata: {
    kind: "event", status: "validated", confidence: 0.98, tags: ["episode", "leaf", "photosynthesis"], provenance, evidenceRefs: ["fixture://lab/leaf-observation"]
  }},
  { id: "concept-chlorophyll", content: "Chlorophyll absorbs light energy used in photosynthesis", metadata: {
    kind: "concept", status: "validated", confidence: 0.97, tags: ["semantic", "light", "energy"], provenance, evidenceRefs: ["fixture://science/chlorophyll"]
  }},
  { id: "procedure-observe-leaf", content: "Use a microscope to inspect leaf cells", metadata: {
    kind: "procedure", status: "observed", confidence: 0.8, tags: ["procedural", "microscope"], provenance, evidenceRefs: ["fixture://lab/procedure"]
  }},
  { id: "superseded-claim", content: "Photosynthesis occurs only at night", metadata: {
    kind: "hypothesis", status: "superseded", confidence: 1, tags: ["photosynthesis"], provenance, evidenceRefs: []
  }}
];
const relations = [
  { id: "rel-episode-concept", from: "episode-photosynthesis", to: "concept-chlorophyll", type: "associated_with", status: "validated", confidence: 0.95, provenance, evidenceRefs: ["fixture://review/association"] },
  { id: "rel-concept-procedure", from: "concept-chlorophyll", to: "procedure-observe-leaf", type: "requires", status: "proposed", confidence: 0.7, provenance, evidenceRefs: [] }
];

async function withStore(run) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-connected-memory-"));
  const filePath = join(directory, "knowledge.sqlite");
  let store;
  try {
    store = await new SqliteKnowledgeStore({ filePath }).open();
    await store.addMany(records.map(record => ({ ...record, createdAt: recordedAt })));
    for (const relation of relations) await store.addRelation(relation);
    await run({ store, filePath });
  } finally {
    if (store) await store.close();
    await rm(directory, { recursive: true, force: true });
  }
}

function task() {
  return createGoalTask({
    id: "photosynthesis-memory-task",
    goal: "Explain the photosynthesis observation using light energy",
    successCriteria: ["Connect the observation to the role of chlorophyll"],
    createdAt: recordedAt
  });
}

test("retrieves direct evidence and validated associated knowledge from shared SQLite", async () => {
  await withStore(async ({ store }) => {
    const retrieveKnowledge = createConnectedMemoryRetriever({ store });
    const result = await retrieveKnowledge({ goal: "photosynthesis observation", successCriteria: ["light energy"] });
    assert.equal(result[0].id, "episode-photosynthesis");
    assert.ok(result.some(item => item.id === "concept-chlorophyll"));
    assert.equal(result.find(item => item.id === "concept-chlorophyll").retrievalTrace.source, "associated");
    assert.deepEqual(result.find(item => item.id === "concept-chlorophyll").retrievalTrace.path.map(edge => edge.id), ["rel-episode-concept"]);
    assert.ok(!result.some(item => item.id === "procedure-observe-leaf"), "proposed relation is excluded by default");
  });
});

test("cognitive cycle exposes memory kinds and association paths without treating them as proof", async () => {
  await withStore(async ({ store }) => {
    const result = await runCognitiveCycle({
      task: task(),
      retrieveKnowledge: createConnectedMemoryRetriever({ store })
    });
    assert.deepEqual(result.memory.kinds, { concept: 1, event: 1 });
    assert.equal(result.memory.associations.length, 1);
    assert.equal(result.memory.associations[0].recordId, "concept-chlorophyll");
    assert.equal(result.memory.associations[0].path[0].status, "validated");
    assert.equal(result.knowledge.validatedEvidence.length, 2);
    assert.equal(result.completion.status, "not_evaluated");
  });
});

test("restores connected memory and relationship traversal after SQLite restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-connected-restart-"));
  const filePath = join(directory, "knowledge.sqlite");
  let store;
  try {
    store = await new SqliteKnowledgeStore({ filePath }).open();
    await store.addMany(records.map(record => ({ ...record, createdAt: recordedAt })));
    for (const relation of relations) await store.addRelation(relation);
    await store.close();
    store = await new SqliteKnowledgeStore({ filePath }).open();
    const result = await runCognitiveCycle({
      task: task(),
      retrieveKnowledge: createConnectedMemoryRetriever({ store })
    });
    assert.deepEqual(result.memory.associations.map(item => item.recordId), ["concept-chlorophyll"]);
    assert.equal(result.memory.kinds.event, 1);
    assert.equal(result.completion.status, "not_evaluated");
  } finally {
    if (store) await store.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("can explicitly include proposed relations while preserving their status in the trace", async () => {
  await withStore(async ({ store }) => {
    const retrieveKnowledge = createConnectedMemoryRetriever({
      store, maxHops: 2, relationStatuses: ["validated", "proposed"]
    });
    const result = await retrieveKnowledge({ goal: "photosynthesis observation" });
    const procedure = result.find(item => item.id === "procedure-observe-leaf");
    assert.ok(procedure);
    assert.equal(procedure.retrievalTrace.path[1].status, "proposed");
  });
});

test("validates bounded scan and relation traversal configuration", async () => {
  await withStore(async ({ store }) => {
    assert.throws(() => createConnectedMemoryRetriever({ store, maxScan: 0 }), /maxScan/);
    assert.throws(() => createConnectedMemoryRetriever({ store, maxHops: 6 }), /maxHops/);
    assert.throws(() => createConnectedMemoryRetriever({ store, relationStatuses: ["rejected"] }), /relationStatuses/);
  });
});

test("requires the shared SQLite store relation interface", () => {
  assert.throws(() => createConnectedMemoryRetriever({ store: { list() {} } }), /relation APIs/);
});
