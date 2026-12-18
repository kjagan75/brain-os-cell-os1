import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../../e0041p/src/sqlite-knowledge-revision-repository.mjs";
import { SharedKnowledgeAdapter } from "../src/shared-knowledge-adapter.mjs";

const makeSummary = (support, refs) => ({
  families: [{
    id: "family-0001", mature: true, support,
    independentObservationSupport: support, observationRefs: refs,
    prototypeTokens: ["feature:opaque-a"],
    featureRegularities: [{ token: "opaque-a", support, independentObservationSupport: support, prevalence: 1 }]
  }],
  relationPatterns: []
});

test("E5 hypotheses use the existing shared SQLite store and append-only revision lifecycle across restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-e5-shared-"));
  const databasePath = join(directory, "brain-os.sqlite");
  let store, revisions;
  try {
    store = await new SqliteKnowledgeStore({ filePath: databasePath }).open();
    revisions = await new SqliteKnowledgeRevisionRepository({ filePath: databasePath }).open();
    const adapter = new SharedKnowledgeAdapter({ knowledgeStore: store, revisionRepository: revisions });
    const first = await adapter.persistSummary(makeSummary(2, ["observation-a", "observation-b"]));
    assert.equal(first[0].action, "bootstrapped");
    const head = revisions.getCurrent("e5-open-world:entity-family:family-0001");
    assert.equal(head.version, 1);
    assert.equal(head.record.metadata.epistemicStatus, "hypothesis");
    assert.equal(head.record.metadata.validated, false);
    await revisions.close();
    await store.close();

    store = await new SqliteKnowledgeStore({ filePath: databasePath }).open();
    revisions = await new SqliteKnowledgeRevisionRepository({ filePath: databasePath }).open();
    const resumed = new SharedKnowledgeAdapter({ knowledgeStore: store, revisionRepository: revisions });
    const unchanged = await resumed.persistSummary(makeSummary(2, ["observation-a", "observation-b"]));
    assert.equal(unchanged[0].action, "unchanged");
    const revised = await resumed.persistSummary(makeSummary(3, ["observation-a", "observation-b", "observation-c"]));
    assert.equal(revised[0].action, "revised");
    assert.equal(revisions.getCurrent("e5-open-world:entity-family:family-0001").version, 2);
    assert.deepEqual(revisions.listEvents("e5-open-world:entity-family:family-0001").map(event => event.eventType), ["bootstrap", "revise"]);
    assert.equal(store.list().length, 2);
  } finally {
    if (revisions) await revisions.close();
    if (store) await store.close();
    await rm(directory, { recursive: true, force: true });
  }
});
