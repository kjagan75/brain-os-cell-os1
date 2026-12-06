import test from "node:test";
import assert from "node:assert/strict";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";

const password = process.env.NEO4J_PASSWORD ?? "brainos-test-password";
const prefix = "e0041g-test-" + process.pid + "-";
let graph;
const ids = [0,1,2,3].map(i => prefix + i);

test("Neo4j graph supports nodes, relationships, bounded traversal and graph-of-graphs", async t => {
  graph = await Neo4jKnowledgeGraph.connect({ password });
  const nodes = ids.map((id,i) => ({ id, kind: i === 0 ? "Observation" : "Concept", content: "node-" + i, metadata: { ordinal: i } }));
  await graph.addNodes(nodes);
  await graph.addEdges([
    { from: ids[0], to: ids[1], kind: "SUPPORTS" },
    { from: ids[1], to: ids[2], kind: "RELATED_TO" },
    { from: ids[2], to: ids[3], kind: "DERIVED_FROM" }
  ]);
  assert.deepEqual(await graph.getNode(ids[0]), { ...nodes[0], createdAt: (await graph.getNode(ids[0])).createdAt });
  assert.equal((await graph.traverse(ids[0], { maxDepth: 1 })).length, 1);
  assert.equal((await graph.traverse(ids[0], { maxDepth: 3 })).length, 3);

  await graph.createGraph({ id: prefix + "domain", name: "test-domain", level: 1 });
  await graph.createGraph({ id: prefix + "global", name: "global", level: 2 });
  await graph.attachToGraph(prefix + "domain", { nodeId: ids[0] });
  await graph.attachToGraph(prefix + "global", { childGraphId: prefix + "domain" });

  const counts = await graph.counts();
  assert.ok(counts.nodes >= 4);
  assert.ok(counts.relationships >= 3);
  await t.test("rejects unsafe or invalid inputs", async () => {
    await assert.rejects(() => graph.addNodes([{ id: "", kind: "Fact", content: "bad" }]), /node.id/);
    await assert.rejects(() => graph.traverse(ids[0], { maxDepth: 7 }), /maxDepth/);
  });
});

test.after(async () => { if (graph) { await graph.deleteNodes(ids); await graph.close(); } });
