import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";

test("SQLite writes use the requested per-type transaction boundaries and preserve graph fields", async () => {
  const dir = await mkdtemp(join(tmpdir(), "e004-sqlite-batches-"));
  const graph = await new SqliteGraphBaseline(join(dir, "graph.sqlite")).open();
  try {
    const nodes = Array.from({ length: 1201 }, (_, i) => ({
      id: "n" + i, kind: i % 2 ? "Concept" : "Observation",
      content: "node " + i, createdAt: "2026-01-01T00:00:00.000Z",
      metadata: { ordinal: i, source: "fixture" }
    }));
    const edges = Array.from({ length: 2001 }, (_, i) => ({
      from: "n" + (i % nodes.length), to: "n" + ((i + 1 + Math.floor(i / nodes.length) * 3) % nodes.length),
      kind: "REL_" + Math.floor(i / nodes.length), weight: 0.5, createdAt: "2026-01-02T00:00:00.000Z"
    }));

    const stats = graph.write(nodes, edges, { nodeBatchSize: 500, edgeBatchSize: 1000 });
    assert.deepEqual(stats, {
      nodesWritten: 1201, edgesWritten: 2001,
      nodeBatchSize: 500, edgeBatchSize: 1000,
      nodeTransactions: 3, edgeTransactions: 3, totalTransactions: 6
    });
    assert.deepEqual(graph.counts(), { nodes: 1201, relationships: 2001 });
    assert.deepEqual(graph.getNode("n17"), {
      id: "n17", kind: "Concept", content: "node 17",
      createdAt: "2026-01-01T00:00:00.000Z",
      metadata: { ordinal: 17, source: "fixture" }
    });
    // With this fixture, six hops reach n1, n10 and n11 first; n100 is not reachable
    // within the depth bound. Keep the assertion aligned with the generated graph.
    assert.deepEqual(graph.traverse("n0", 6).slice(0, 3), ["n1", "n10", "n11"]);
    assert.throws(() => graph.write(nodes, edges, { nodeBatchSize: 0 }), /nodeBatchSize/);
  } finally {
    graph.close();
    await rm(dir, { recursive: true, force: true });
  }
});
