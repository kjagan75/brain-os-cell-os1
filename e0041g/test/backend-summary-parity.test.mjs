import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";
import { buildAbstractionSummary } from "../src/abstraction-summary.mjs";
import { AbstractionSummaryCache } from "../src/abstraction-summary-cache.mjs";

test("Neo4j reference and SQLite primary adapter produce equivalent nested summaries and cache behaviour", {
  skip: !process.env.NEO4J_PASSWORD
}, async () => {
  const suffix = Date.now().toString(36);
  const id = value => suffix + "-" + value;
  const dir = await mkdtemp(join(tmpdir(),"brainos-parity-"));
  const sqlite = await new SqliteGraphBaseline(join(dir,"graph.sqlite")).open();
  const neo = await Neo4jKnowledgeGraph.connect();
  const sqliteCache = new AbstractionSummaryCache();
  const neoCache = new AbstractionSummaryCache();
  const createdAt = "2026-01-01T00:00:00.000Z";
  const nodes = ["a","b"].map(value=>({id:id(value),kind:"Fact",content:value.toUpperCase(),createdAt,metadata:{origin:"parity-test"}}));
  const edges = [{from:id("a"),to:id("b"),kind:"SUPPORTS",weight:0.75,createdAt}];
  try {
    sqlite.write(nodes,edges);
    await neo.addNodes(nodes);
    await neo.addEdges(edges);
    sqlite.createGraph({id:id("root"),name:"Root"});
    sqlite.createGraph({id:id("child"),name:"Child"});
    await neo.createGraph({id:id("root"),name:"Root"});
    await neo.createGraph({id:id("child"),name:"Child"});
    sqlite.attachNodeToGraph(id("root"),id("a"));
    sqlite.attachNodeToGraph(id("child"),id("a"));
    sqlite.attachNodeToGraph(id("child"),id("b"));
    sqlite.attachChildGraph(id("root"),id("child"));
    await neo.attachToGraph(id("root"),{nodeId:id("a")});
    await neo.attachToGraph(id("child"),{nodeId:id("a")});
    await neo.attachToGraph(id("child"),{nodeId:id("b")});
    await neo.attachToGraph(id("root"),{childGraphId:id("child")});

    const sqliteSummary = await buildAbstractionSummary(sqlite,id("root"));
    const neoSummary = await buildAbstractionSummary(neo,id("root"));
    assert.deepEqual(sqliteSummary,neoSummary);
    assert.deepEqual(await sqliteCache.get(sqlite,id("root")),await neoCache.get(neo,id("root")));
    await sqliteCache.get(sqlite,id("root"));
    await neoCache.get(neo,id("root"));

    sqlite.updateNode({id:id("b"),kind:"Fact",content:"B-UPDATED",metadata:{origin:"parity-test"}});
    await neo.addNodes([{...nodes[1],content:"B-UPDATED"}]);
    const sqliteAfter = await sqliteCache.get(sqlite,id("root"));
    const neoAfter = await neoCache.get(neo,id("root"));
    assert.deepEqual(sqliteAfter,neoAfter);
    assert.equal(sqliteAfter.nodes.find(node=>node.id===id("b")).content,"B-UPDATED");
    assert.equal(sqliteCache.stats().staleReads,0);
    assert.equal(neoCache.stats().staleReads,0);
  } finally {
    sqlite.close();
    await neo.deleteNodes(nodes.map(node=>node.id));
    await neo.close();
    await rm(dir,{recursive:true,force:true});
  }
});
