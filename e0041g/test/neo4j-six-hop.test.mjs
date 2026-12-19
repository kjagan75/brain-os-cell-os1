import test from "node:test";
import assert from "node:assert/strict";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";

test("Neo4j traversal accepts six hops and rejects depths outside the contract", async () => {
  let cypher = "";
  const session = {
    async executeRead(work) {
      return work({ run: async query => {
        cypher = query;
        return { records: [{ get: () => "n6" }] };
      }});
    },
    async close() {}
  };
  const graph = new Neo4jKnowledgeGraph({ session: () => session, async close() {} }, "neo4j");
  try {
    assert.deepEqual(await graph.traverse("n0", { maxDepth: 6 }), ["n6"]);
    assert.match(cypher, /RELATED_TO\*1\.\.6/);
    await assert.rejects(() => graph.traverse("n0", { maxDepth: 7 }), /between 1 and 6/);
    await assert.rejects(() => graph.traverse("n0", { maxDepth: 0 }), /between 1 and 6/);
  } finally {
    await graph.close();
  }
});
