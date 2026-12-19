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


test("Neo4j edge, membership and graph metadata mutations invalidate ancestors", async () => {
  const rootId = prefix + "mutation-root";
  const childId = prefix + "mutation-child";
  const otherGraphId = prefix + "mutation-other-graph";
  const otherNodeId = prefix + "mutation-other-node";
  const a = prefix + "mutation-a";
  const b = prefix + "mutation-b";
  await graph.addNodes([
    {id:a,kind:"Fact",content:"A",metadata:{}},
    {id:b,kind:"Fact",content:"B",metadata:{}},
    {id:otherNodeId,kind:"Fact",content:"other",metadata:{}}
  ]);
  await graph.addEdges([{from:a,to:b,kind:"SUPPORTS",weight:1}]);
  await graph.createGraph({id:rootId,name:"Mutation Root",level:0});
  await graph.createGraph({id:childId,name:"Mutation Child",level:1});
  await graph.createGraph({id:otherGraphId,name:"Unrelated Graph",level:0});
  await graph.attachToGraph(otherGraphId,{nodeId:otherNodeId});
  await graph.attachToGraph(childId,{nodeId:a});
  await graph.attachToGraph(childId,{nodeId:b});
  await graph.attachToGraph(rootId,{childGraphId:childId});

  const cache = new AbstractionSummaryCache();
  const initial = await cache.get(graph,rootId);
  let rootRevision = (await graph.getGraph(rootId)).revision;
  await graph.createGraph({id:childId,name:"Mutation Child Renamed",level:1});
  assert.ok((await graph.getGraph(rootId)).revision > rootRevision);
  const renamed = await cache.get(graph,rootId);
  assert.equal(renamed.childGraphs.find(g=>g.id===childId).name,"Mutation Child Renamed");

  rootRevision = (await graph.getGraph(rootId)).revision;
  assert.equal(await graph.updateEdge({from:a,to:b,kind:"SUPPORTS",weight:0.25}),true);
  assert.ok((await graph.getGraph(rootId)).revision > rootRevision);
  const changed = await cache.get(graph,rootId);
  assert.equal(changed.edges.find(e=>e.kind==="SUPPORTS").weight,0.25);

  rootRevision = (await graph.getGraph(rootId)).revision;
  assert.equal(await graph.deleteEdge({from:a,to:b,kind:"SUPPORTS"}),true);
  assert.ok((await graph.getGraph(rootId)).revision > rootRevision);
  const deleted = await cache.get(graph,rootId);
  assert.equal(deleted.edges.some(e=>e.kind==="SUPPORTS"),false);

  rootRevision = (await graph.getGraph(rootId)).revision;
  await graph.deleteNodes([a]);
  assert.ok((await graph.getGraph(rootId)).revision > rootRevision);
  const withoutNode = await cache.get(graph,rootId);
  assert.equal(withoutNode.nodes.some(n=>n.id===a),false);

  rootRevision = (await graph.getGraph(rootId)).revision;
  assert.equal(await graph.detachFromGraph(childId,{nodeId:b}),true);
  assert.ok((await graph.getGraph(rootId)).revision > rootRevision);
  rootRevision = (await graph.getGraph(rootId)).revision;
  assert.equal(await graph.detachFromGraph(rootId,{childGraphId:childId}),true);
  assert.ok((await graph.getGraph(rootId)).revision > rootRevision);
  assert.equal((await cache.get(graph,rootId)).childGraphs.length,0);

  await graph.attachToGraph(rootId,{childGraphId:childId});
  const unchangedRevision = (await graph.getGraph(rootId)).revision;
  assert.equal(await graph.updateEdge({from:a,to:b,kind:"MISSING",weight:2}),false);
  assert.equal((await graph.getGraph(rootId)).revision,unchangedRevision);
  await assert.rejects(() => graph.addEdges([{from:a,to:prefix+"missing-endpoint",kind:"INVALID"}]),/edge endpoint not found/);
  assert.equal((await graph.getGraph(rootId)).revision,unchangedRevision);
  await assert.rejects(() => graph.attachToGraph(childId,{childGraphId:rootId}),/cycle/);
  assert.equal((await graph.getGraph(rootId)).revision,unchangedRevision);
  assert.equal(cache.stats().staleReads,0);
  assert.notDeepEqual(initial,deleted);
  const stableSummary = await cache.get(graph,rootId);
  const hitsBeforeUnrelatedMutation = cache.stats().hits;
  await graph.addNodes([{id:otherNodeId,kind:"Fact",content:"other-updated",metadata:{}}]);
  const afterUnrelatedMutation = await cache.get(graph,rootId);
  assert.deepEqual(afterUnrelatedMutation,stableSummary);
  assert.equal(cache.stats().hits,hitsBeforeUnrelatedMutation+1);
  await graph.deleteNodes([a,b,otherNodeId]);
});

test("Neo4j cache retries a real concurrent mutation during summary construction", async () => {
  const rootId = prefix + "snapshot-root";
  const childId = prefix + "snapshot-child";
  const nodeId = prefix + "snapshot-node";
  await graph.addNodes([{id:nodeId,kind:"Fact",content:"before",metadata:{}}]);
  await graph.createGraph({id:rootId,name:"Snapshot Root",level:0});
  await graph.createGraph({id:childId,name:"Snapshot Child",level:1});
  await graph.attachToGraph(childId,{nodeId});
  await graph.attachToGraph(rootId,{childGraphId:childId});

  let mutate = true;
  const concurrentStore = {
    getGraph: id => graph.getGraph(id),
    getGraphRevisionVector: ids => graph.getGraphRevisionVector(ids),
    async getGraphContents(id) {
      const contents = await graph.getGraphContents(id);
      if (id === childId && mutate) {
        mutate = false;
        await graph.addNodes([{id:nodeId,kind:"Fact",content:"after",metadata:{}}]);
      }
      return contents;
    }
  };
  const cache = new AbstractionSummaryCache({maxBuildAttempts:3});
  const summary = await cache.get(concurrentStore,rootId);
  assert.equal(summary.nodes.find(n=>n.id===nodeId).content,"after");
  assert.equal(cache.stats().snapshotRetries,1);
  assert.equal(cache.stats().staleReads,0);
  await graph.deleteNodes([nodeId]);
});
