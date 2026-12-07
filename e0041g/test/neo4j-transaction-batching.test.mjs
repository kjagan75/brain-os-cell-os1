import test from "node:test";
import assert from "node:assert/strict";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";

test("Neo4j node and edge writes report the same batch transaction counts as SQLite", async () => {
  const calls = [];
  let closes = 0;
  const session = {
    async run() { return { records: [] }; },
    async executeWrite(work) {
      return work({ run: async (query, params) => {
        if (params.rows) calls.push({ query, rows: params.rows.length });
          if (params.ids) return { records: [{ get: () => [] }] };
        return { records: [] };
      }});
    },
    async close() { closes += 1; }
  };
  const driver = { session: () => session, async close() {} };
  const graph = new Neo4jKnowledgeGraph(driver, "neo4j");
  try {
    const nodes = Array.from({ length: 1201 }, (_, i) => ({
      id: "n" + i, kind: "Concept", content: "node " + i,
      createdAt: "2026-01-01T00:00:00.000Z", metadata: { ordinal: i }
    }));
    const edges = Array.from({ length: 2001 }, (_, i) => ({
      from: "n" + (i % nodes.length), to: "n" + ((i + 1 + Math.floor(i / nodes.length) * 3) % nodes.length),
      kind: "REL_" + Math.floor(i / nodes.length), weight: 1, createdAt: "2026-01-02T00:00:00.000Z"
    }));
    const nodeStats = await graph.addNodes(nodes, { batchSize: 500 });
    const edgeStats = await graph.addEdges(edges, { batchSize: 1000 });
    assert.deepEqual(nodeStats, { recordsWritten: 1201, batchSize: 500, transactions: 3 });
    assert.deepEqual(edgeStats, { recordsWritten: 2001, batchSize: 1000, transactions: 3 });
    assert.deepEqual(calls.map(x => x.rows), [500, 500, 201, 1000, 1000, 1]);
    assert.equal(calls.length, 6);
  } finally {
    await graph.close();
  }
  assert.equal(closes, 1);
});
