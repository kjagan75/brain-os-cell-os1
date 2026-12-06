import test from "node:test";
import assert from "node:assert/strict";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";

test("Neo4j adapter reuses one session for the adapter lifetime", async () => {
  let sessionCreations = 0;
  let sessionCloses = 0;
  let driverCloses = 0;
  const session = {
    async run() { return { records: [] }; },
    async executeRead(work) {
      return work({ run: async () => ({ records: [] }) });
    },
    async executeWrite(work) {
      return work({ run: async query => {
        if (query.includes("count(n)")) {
          return { records: [{ get: key => ({ toNumber: () => key === "nodes" ? 0 : 0 }) }] };
        }
        return { records: [] };
      } });
    },
    async close() { sessionCloses += 1; }
  };
  const driver = {
    session() { sessionCreations += 1; return session; },
    async close() { driverCloses += 1; }
  };

  const graph = new Neo4jKnowledgeGraph(driver, "neo4j");
  await graph.initialize();
  assert.equal(await graph.getNode("missing"), null);
  assert.deepEqual(await graph.counts(), { nodes: 0, relationships: 0 });
  await graph.deleteNodes(["missing"]);

  assert.equal(sessionCreations, 1, "one session should serve initialize, reads and writes");
  await graph.close();
  assert.equal(sessionCloses, 1, "the shared session should close exactly once");
  assert.equal(driverCloses, 1, "the driver should close exactly once");
  await graph.close();
  assert.equal(sessionCloses, 1);
  assert.equal(driverCloses, 1);
  await assert.rejects(() => graph.counts(), /closed/);
});
