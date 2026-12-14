import { createGoalTask } from "./goal-task.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { createSqliteKnowledgeRetriever } from "./sqlite-knowledge-retriever.mjs";
import { runCognitiveCycle } from "./cognitive-cycle.mjs";

const task = createGoalTask({
  id: "booking-memory-1", goal: "Understand booking confirmation",
  successCriteria: ["Find the booking confirmation step"],
  createdAt: "2026-12-09T12:00:00.000Z"
});
const provenance = { sourceType: "experiment", sourceRef: "fixture:booking-memory", recordedAt: "2026-12-09T12:00:00.000Z" };
const fixture = [
  { id: "booking-confirmed", content: "The booking confirmation event is emitted after payment succeeds", metadata: {
    kind: "event", status: "validated", confidence: 0.95, tags: ["booking", "confirmation"],
    provenance, evidenceRefs: ["workflow/booking.test.mjs"]
  }},
  { id: "payment-timeout", content: "Payment timeout can interrupt a booking", metadata: {
    kind: "observation", status: "observed", confidence: 0.8, tags: ["payment", "timeout"],
    provenance, evidenceRefs: ["workflow/payment.test.mjs"]
  }},
  { id: "old-email-claim", content: "Old email confirmation implementation", metadata: {
    kind: "hypothesis", status: "superseded", confidence: 1, tags: ["email"],
    provenance, evidenceRefs: []
  }}
];

async function withStore(run) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-memory-"));
  const filePath = join(directory, "knowledge.sqlite");
  let store;
  try {
    store = await new SqliteKnowledgeStore({ filePath }).open();
    await store.addMany(fixture.map(item => ({
      id: item.id, content: item.content, metadata: item.metadata, createdAt: provenance.recordedAt
    })));
    await run({ store, filePath });
  } finally {
    if (store) await store.close();
    await rm(directory, { recursive: true, force: true });
  }
}

test("retrieves shared SQLite knowledge by deterministic lexical relevance", async () => {
  await withStore(async ({ store }) => {
    const retrieveKnowledge = createSqliteKnowledgeRetriever({ store });
    const result = await retrieveKnowledge({ goal: "booking confirmation", successCriteria: ["confirmation step"] });
    assert.equal(result[0].id, "booking-confirmed");
    assert.ok(result.some(item => item.id === "payment-timeout"));
  });
});

test("cognitive cycle restores and uses persistent evidence after store restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-restart-"));
  const filePath = join(directory, "knowledge.sqlite");
  let store;
  try {
    store = await new SqliteKnowledgeStore({ filePath }).open();
    await store.addMany(fixture.map(item => ({
      id: item.id, content: item.content, metadata: item.metadata, createdAt: provenance.recordedAt
    })));
    await store.close();
    store = await new SqliteKnowledgeStore({ filePath }).open();
    const result = await runCognitiveCycle({
      task,
      retrieveKnowledge: createSqliteKnowledgeRetriever({ store })
    });
    assert.deepEqual(result.knowledge.validatedEvidence.map(item => item.id), ["booking-confirmed"]);
    assert.ok(result.knowledge.excluded.some(item => item.id === "old-email-claim"));
    assert.equal(result.completion.status, "not_evaluated");
  } finally {
    if (store) await store.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("requires an open shared store and bounded scan limit", () => {
  assert.throws(() => createSqliteKnowledgeRetriever({}), /open SQLite knowledge store/);
  assert.throws(() => createSqliteKnowledgeRetriever({ store: { list() {} }, maxScan: 0 }), /maxScan/);
});

test("rejects malformed persisted evidence rather than silently trusting it", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-invalid-memory-"));
  const filePath = join(directory, "knowledge.sqlite");
  let store;
  try {
    store = await new SqliteKnowledgeStore({ filePath }).open();
    await store.add({ id: "broken", content: "booking confirmation", metadata: { status: "validated" } });
    const retrieveKnowledge = createSqliteKnowledgeRetriever({ store });
    await assert.rejects(() => runCognitiveCycle({ task, retrieveKnowledge }), /unsupported knowledge kind/);
  } finally {
    if (store) await store.close();
    await rm(directory, { recursive: true, force: true });
  }
});
