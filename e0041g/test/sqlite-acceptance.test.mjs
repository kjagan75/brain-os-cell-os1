import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";
import { AbstractionSummaryCache } from "../src/abstraction-summary-cache.mjs";

test("SQLite graph survives close/reopen and reconstructs disposable summaries from durable state", async () => {
  const dir = await mkdtemp(join(tmpdir(), "brainos-sqlite-reopen-"));
  const file = join(dir, "graph.sqlite");
  let store = await new SqliteGraphBaseline(file).open();
  try {
    store.write(
      [
        { id: "durable-a", kind: "Fact", content: "persisted A", metadata: { source: "test" } },
        { id: "durable-b", kind: "Fact", content: "persisted B", metadata: {} }
      ],
      [{ from: "durable-a", to: "durable-b", kind: "SUPPORTS", weight: 0.8 }]
    );
    store.createGraph({ id: "durable-root", name: "Durable root" });
    store.createGraph({ id: "durable-child", name: "Durable child", level: 1 });
    store.attachNodeToGraph("durable-child", "durable-a");
    store.attachNodeToGraph("durable-child", "durable-b");
    store.attachChildGraph("durable-root", "durable-child");

    const firstCache = new AbstractionSummaryCache();
    const beforeClose = await firstCache.get(store, "durable-root");
    const rootRevisionBeforeClose = store.getGraph("durable-root").revision;
    assert.equal(firstCache.stats().entries, 1);
    store.close();

    store = await new SqliteGraphBaseline(file).open();
    const rebuiltCache = new AbstractionSummaryCache();
    assert.equal(rebuiltCache.stats().entries, 0, "derived cache must start empty after process/database reopen");
    assert.deepEqual(store.getNode("durable-a").metadata, { source: "test" });
    assert.equal(store.getGraph("durable-root").revision, rootRevisionBeforeClose);
    const afterReopen = await rebuiltCache.get(store, "durable-root");
    assert.deepEqual(afterReopen, beforeClose);
    assert.equal(rebuiltCache.stats().rebuilds, 1);
    assert.equal(rebuiltCache.stats().staleReads, 0);
  } finally {
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("SQLite cache fails closed when every bounded summary build races with a mutation", async () => {
  const dir = await mkdtemp(join(tmpdir(), "brainos-sqlite-fail-closed-"));
  const store = await new SqliteGraphBaseline(join(dir, "graph.sqlite")).open();
  try {
    store.write([{ id: "race-node", kind: "Fact", content: "initial" }], []);
    store.createGraph({ id: "race-root", name: "Race root" });
    store.createGraph({ id: "race-child", name: "Race child", level: 1 });
    store.attachNodeToGraph("race-child", "race-node");
    store.attachChildGraph("race-root", "race-child");

    let forcedRaces = 0;
    const racingStore = {
      getGraph: id => store.getGraph(id),
      getGraphRevisionVector: ids => store.getGraphRevisionVector(ids),
      getGraphContents(id) {
        const snapshot = store.getGraphContents(id);
        if (id === "race-child") {
          forcedRaces += 1;
          store.updateNode({
            id: "race-node",
            kind: "Fact",
            content: "mutation-" + forcedRaces,
            metadata: {}
          });
        }
        return snapshot;
      }
    };
    const cache = new AbstractionSummaryCache({ maxBuildAttempts: 2 });
    await assert.rejects(
      () => cache.get(racingStore, "race-root"),
      /refusing to cache an inconsistent snapshot/
    );
    assert.equal(forcedRaces, 2, "each permitted build attempt must be forced to race");
    assert.equal(cache.stats().snapshotRetries, 2);
    assert.equal(cache.stats().entries, 0, "an inconsistent summary must never be published");
    assert.equal(cache.stats().rebuilds, 0);
    assert.equal(cache.stats().staleReads, 0);
  } finally {
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
});
