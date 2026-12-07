import test from "node:test";
import assert from "node:assert/strict";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";
import { buildAbstractionSummary } from "../src/abstraction-summary.mjs";
import { AbstractionSummaryCache } from "../src/abstraction-summary-cache.mjs";

const password = process.env.NEO4J_PASSWORD ?? "brainos-test-password";
const prefix = "e0041g-test-" + process.pid + "-";
let graph;
let sqlite;
let sqliteDir;
const ids = [0,1,2,3].map(i => prefix + i);

test("Neo4j graph supports nodes, relationships, bounded traversal and graph-of-graphs", async t => {
  graph = await Neo4jKnowledgeGraph.connect({ password });
  sqliteDir = await mkdtemp(join(tmpdir(),"brainos-neo4j-parity-"));
  sqlite = await new SqliteGraphBaseline(join(sqliteDir,"graph.sqlite")).open();
  const createdAt = "2026-01-01T00:00:00.000Z";
  const nodes = ids.map((id,i) => ({ id, kind: i === 0 ? "Observation" : "Concept", content: "node-" + i, createdAt, metadata: { ordinal: i } }));
  const edges = [
    { from: ids[0], to: ids[1], kind: "SUPPORTS", createdAt },
    { from: ids[1], to: ids[2], kind: "RELATED_TO", createdAt },
    { from: ids[2], to: ids[3], kind: "DERIVED_FROM", createdAt }
  ];
  sqlite.write(nodes,edges);
  await graph.addNodes(nodes);
  await graph.addEdges(edges);
  assert.deepEqual(await graph.getNode(ids[0]), { ...nodes[0], createdAt: (await graph.getNode(ids[0])).createdAt });
  assert.equal((await graph.traverse(ids[0], { maxDepth: 1 })).length, 1);
  assert.equal((await graph.traverse(ids[0], { maxDepth: 3 })).length, 3);

  await graph.createGraph({ id: prefix + "domain", name: "test-domain", level: 1 });
  await graph.createGraph({ id: prefix + "global", name: "global", level: 2 });
  sqlite.createGraph({ id: prefix + "domain", name: "test-domain", level: 1 });
  sqlite.createGraph({ id: prefix + "global", name: "global", level: 2 });
  await graph.attachToGraph(prefix + "domain", { nodeId: ids[0] });
  await graph.attachToGraph(prefix + "global", { childGraphId: prefix + "domain" });
  sqlite.attachNodeToGraph(prefix + "domain",ids[0]);
  sqlite.attachChildGraph(prefix + "global",prefix + "domain");
  const sqliteRevisionBeforeDuplicate = sqlite.getGraph(prefix+"global").revision;
  const neoRevisionBeforeDuplicate = (await graph.getGraph(prefix+"global")).revision;
  sqlite.attachChildGraph(prefix+"global",prefix+"domain");
  await graph.attachToGraph(prefix+"global",{childGraphId:prefix+"domain"});
  assert.equal(sqlite.getGraph(prefix+"global").revision,sqliteRevisionBeforeDuplicate);
  assert.equal((await graph.getGraph(prefix+"global")).revision,neoRevisionBeforeDuplicate);

  const sqliteSummary = await buildAbstractionSummary(sqlite,prefix+"global");
  const neoSummary = await buildAbstractionSummary(graph,prefix+"global");
  assert.deepEqual(sqliteSummary,neoSummary);
  const sqliteCache = new AbstractionSummaryCache();
  const neoCache = new AbstractionSummaryCache();
  assert.deepEqual(await sqliteCache.get(sqlite,prefix+"global"),await neoCache.get(graph,prefix+"global"));
  sqlite.updateNode({id:ids[0],kind:nodes[0].kind,content:"updated-node",metadata:nodes[0].metadata});
  await graph.addNodes([{...nodes[0],content:"updated-node"}]);
  assert.deepEqual(await sqliteCache.get(sqlite,prefix+"global"),await neoCache.get(graph,prefix+"global"));
  assert.equal(sqliteCache.stats().staleReads,0);
  assert.equal(neoCache.stats().staleReads,0);

  const counts = await graph.counts();
  assert.ok(counts.nodes >= 4);
  assert.ok(counts.relationships >= 3);
  await t.test("rejects unsafe or invalid inputs", async () => {
    await assert.rejects(() => graph.addNodes([{ id: "", kind: "Fact", content: "bad" }]), /node.id/);
    await assert.rejects(() => graph.traverse(ids[0], { maxDepth: 7 }), /maxDepth/);
  });
});


test("summary revision reads are sequential for single-session adapters", async () => {
  let active = 0;
  let maxActive = 0;
  const graphs = new Map([
    ["root",{id:"root",name:"root",level:0,revision:1}],
    ["child",{id:"child",name:"child",level:1,revision:2}]
  ]);
  const store = {
    async getGraph(id) {
      active += 1;
      maxActive = Math.max(maxActive,active);
      await new Promise(resolve=>setTimeout(resolve,5));
      active -= 1;
      return graphs.get(id) ?? null;
    },
    async getGraphContents(id) {
      return {nodes:[],edges:[],childGraphs:id==="root"?[{id:"child",name:"child",level:1}]:[]};
    }
  };
  const summary = await buildAbstractionSummary(store,"root");
  assert.deepEqual(summary.dependencies.graphIds,["child","root"]);
  assert.equal(maxActive,1,"graph revision reads must not overlap on a single-session adapter");
});

test.after(async () => {
  if (sqlite) sqlite.close();
  if (sqliteDir) await rm(sqliteDir,{recursive:true,force:true});
  if (graph) { await graph.deleteNodes(ids); await graph.close(); }
});
