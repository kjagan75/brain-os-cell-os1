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


test("SQLite no-op updates and duplicate memberships preserve dependency revisions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "brainos-sqlite-noop-"));
  const store = await new SqliteGraphBaseline(join(dir, "graph.sqlite")).open();
  try {
    store.write(
      [
        { id: "noop-a", kind: "Fact", content: "A", metadata: { stable: true } },
        { id: "noop-b", kind: "Fact", content: "B", metadata: {} }
      ],
      [{ from: "noop-a", to: "noop-b", kind: "RELATED", weight: 0.5 }]
    );
    store.createGraph({ id: "noop-root", name: "Root", level: 0 });
    store.createGraph({ id: "noop-child", name: "Child", level: 1 });
    store.attachNodeToGraph("noop-child", "noop-a");
    store.attachNodeToGraph("noop-child", "noop-b");
    store.attachChildGraph("noop-root", "noop-child");

    const ids = ["noop-root", "noop-child"];
    const before = store.getGraphRevisionVector(ids);
    assert.equal(store.updateNode({
      id: "noop-a", kind: "Fact", content: "A", metadata: { stable: true }
    }), true);
    assert.equal(store.updateEdge({
      from: "noop-a", to: "noop-b", kind: "RELATED", weight: 0.5
    }), true);
    assert.equal(store.updateGraph({ id: "noop-child", name: "Child", level: 1 }), true);
    assert.equal(store.attachNodeToGraph("noop-child", "noop-a"), false);
    assert.equal(store.attachChildGraph("noop-root", "noop-child"), false);
    assert.deepEqual(store.getGraphRevisionVector(ids), before,
      "no-op operations must not invalidate dependent summaries");

    assert.equal(store.updateNode({
      id: "noop-a", kind: "Fact", content: "A changed", metadata: { stable: true }
    }), true);
    assert.notDeepEqual(store.getGraphRevisionVector(ids), before,
      "a real content mutation must advance dependent revisions");
  } finally {
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
});


test("SQLite invalid memberships and containment cycles roll back without revision changes", async () => {
  const dir = await mkdtemp(join(tmpdir(), "brainos-sqlite-invalid-"));
  const store = await new SqliteGraphBaseline(join(dir, "graph.sqlite")).open();
  try {
    store.write([{ id: "invalid-a", kind: "Fact", content: "A" }], []);
    store.createGraph({ id: "invalid-root", name: "Root" });
    store.createGraph({ id: "invalid-child", name: "Child", level: 1 });
    store.createGraph({ id: "invalid-grand", name: "Grand", level: 2 });
    store.attachChildGraph("invalid-root", "invalid-child");
    store.attachChildGraph("invalid-child", "invalid-grand");
    const ids = ["invalid-root", "invalid-child", "invalid-grand"];
    assert.equal(store.db.pragma("foreign_keys", { simple: true }), 1, "SQLite foreign-key enforcement must be explicit");
    const before = store.getGraphRevisionVector(ids);

    assert.throws(() => store.attachNodeToGraph("missing-graph", "invalid-a"), /not found|FOREIGN KEY constraint failed/i);
    assert.throws(() => store.attachNodeToGraph("invalid-root", "missing-node"), /not found|FOREIGN KEY constraint failed/i);
    assert.throws(() => store.attachChildGraph("invalid-grand", "invalid-root"), /cycle/);
    assert.deepEqual(store.getGraphRevisionVector(ids), before,
      "failed membership and cycle operations must roll back without revision changes");
    assert.deepEqual(store.getGraphContents("invalid-grand").childGraphs, []);
  } finally {
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
});


test("SQLite writer contention fails atomically and recovers after the writer releases its lock", async () => {
  const dir = await mkdtemp(join(tmpdir(), "brainos-sqlite-contention-"));
  const file = join(dir, "graph.sqlite");
  const writerA = await new SqliteGraphBaseline(file).open();
  const writerB = await new SqliteGraphBaseline(file).open();
  try {
    writerA.write([{ id: "lock-node", kind: "Fact", content: "before" }], []);
    writerA.createGraph({ id: "lock-graph", name: "Lock graph" });
    writerA.attachNodeToGraph("lock-graph", "lock-node");
    writerB.db.pragma("busy_timeout = 0");

    const revisionBefore = writerA.getGraph("lock-graph").revision;
    writerA.db.exec("BEGIN IMMEDIATE");
    assert.throws(() => writerB.updateNode({
      id: "lock-node", kind: "Fact", content: "blocked", metadata: {}
    }), /locked|busy/i);
    assert.equal(writerA.getNode("lock-node").content, "before");
    assert.equal(writerA.getGraph("lock-graph").revision, revisionBefore);
    writerA.db.exec("ROLLBACK");

    assert.equal(writerB.updateNode({
      id: "lock-node", kind: "Fact", content: "after-release", metadata: {}
    }), true);
    assert.equal(writerA.getNode("lock-node").content, "after-release");
    assert.ok(writerA.getGraph("lock-graph").revision > revisionBefore);
  } finally {
    writerA.close();
    writerB.close();
    await rm(dir, { recursive: true, force: true });
  }
});
