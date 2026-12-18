import test from "node:test";
import assert from "node:assert/strict";
import { SharedKnowledgeAdapter } from "../src/shared-knowledge-adapter.mjs";

function fakeSharedStores() {
  const records = new Map(), heads = new Map(), events = [];
  return {
    records, heads, events,
    knowledgeStore: {
      async add(record) {
        if (records.has(record.id)) throw new Error("duplicate record");
        records.set(record.id, structuredClone(record));
        return structuredClone(record);
      },
      get(id) { return records.get(id) ? structuredClone(records.get(id)) : null; }
    },
    revisionRepository: {
      getCurrent(key) {
        const head = heads.get(key);
        return head ? { record: structuredClone(records.get(head.recordId)), version: head.version } : null;
      },
      bootstrapBelief({ beliefKey, recordId, ...event }) {
        if (!records.has(recordId) || heads.has(beliefKey)) throw new Error("invalid bootstrap");
        heads.set(beliefKey, { recordId, version: 1 });
        events.push({ type: "bootstrap", beliefKey, ...event });
      },
      reviseBelief({ beliefKey, expectedCurrentRecordId, newRecord, ...event }) {
        const head = heads.get(beliefKey);
        if (!head || head.recordId !== expectedCurrentRecordId) throw new Error("stale revision");
        records.set(newRecord.id, structuredClone(newRecord));
        heads.set(beliefKey, { recordId: newRecord.id, version: head.version + 1 });
        events.push({ type: "revise", beliefKey, ...event });
      }
    }
  };
}

const summary = support => ({
  families: [{ id: "family-1", mature: true, support, independentObservationSupport: support, observationRefs: ["obs-a", "obs-b"] }],
  relationPatterns: []
});

test("persists mature structural hypotheses through the injected shared store", async () => {
  const shared = fakeSharedStores();
  const adapter = new SharedKnowledgeAdapter(shared);
  const result = await adapter.persistSummary(summary(2));
  assert.equal(result[0].action, "bootstrapped");
  const record = [...shared.records.values()][0];
  assert.equal(record.metadata.epistemicStatus, "hypothesis");
  assert.equal(record.metadata.validated, false);
  assert.equal(shared.heads.size, 1);
});

test("identical evidence is idempotent and changed evidence creates an append-only revision", async () => {
  const shared = fakeSharedStores();
  const adapter = new SharedKnowledgeAdapter(shared);
  await adapter.persistSummary(summary(2));
  const unchanged = await adapter.persistSummary(summary(2));
  assert.equal(unchanged[0].action, "unchanged");
  const revised = await adapter.persistSummary({
    families: [{ ...summary(3).families[0], observationRefs: ["obs-a", "obs-b", "obs-c"] }],
    relationPatterns: []
  });
  assert.equal(revised[0].action, "revised");
  assert.equal(shared.events.filter(event => event.type === "revise").length, 1);
  assert.equal(shared.heads.get("e5-open-world:entity-family:family-1").version, 2);
});

test("does not persist immature candidates", async () => {
  const shared = fakeSharedStores();
  const adapter = new SharedKnowledgeAdapter(shared);
  const result = await adapter.persistSummary({ families: [{ id: "f", mature: false, support: 1 }], relationPatterns: [] });
  assert.deepEqual(result, []);
  assert.equal(shared.records.size, 0);
});

test("recovers an orphaned deterministic record after interrupted bootstrap", async () => {
  const shared = fakeSharedStores();
  const bootstrap = shared.revisionRepository.bootstrapBelief;
  let failOnce = true;
  shared.revisionRepository.bootstrapBelief = args => {
    if (failOnce) { failOnce = false; throw new Error("simulated interruption"); }
    return bootstrap(args);
  };
  const adapter = new SharedKnowledgeAdapter(shared);
  await assert.rejects(adapter.persistSummary(summary(2)), /simulated interruption/);
  assert.equal(shared.records.size, 1);
  const retry = await adapter.persistSummary(summary(2));
  assert.equal(retry[0].action, "bootstrapped");
  assert.equal(shared.records.size, 1);
});

test("rejects support claims without matching distinct observation references", async () => {
  const shared = fakeSharedStores();
  const adapter = new SharedKnowledgeAdapter(shared);
  await assert.rejects(adapter.persistSummary({
    families: [{ id: "family-1", mature: true, support: 2, observationRefs: ["only-one"] }],
    relationPatterns: []
  }), /match distinct non-empty observation references/);
  assert.equal(shared.records.size, 0);
});
