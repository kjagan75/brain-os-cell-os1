import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";
import { AbstractionSummaryCache } from "../src/abstraction-summary-cache.mjs";

test("SQLite revision triggers invalidate changed descendants and preserve unrelated summaries", async () => {
  const dir = await mkdtemp(join(tmpdir(),"brainos-cache-"));
  const store = await new SqliteGraphBaseline(join(dir,"graph.sqlite")).open();
  const cache = new AbstractionSummaryCache();
  try {
    store.write(
      ["a","b","c","x"].map(id=>({id,kind:"Fact",content:id})),
      [{from:"a",to:"b",kind:"RELATED",weight:1}]
    );
    for (const [id,name] of [["root","Root"],["child","Child"],["other","Other"]]) store.createGraph({id,name});
    store.attachNodeToGraph("root","a");
    store.attachNodeToGraph("child","a");
    store.attachNodeToGraph("child","b");
    store.attachChildGraph("root","child");
    store.attachNodeToGraph("other","x");

    const root1 = await cache.get(store,"root");
    const root2 = await cache.get(store,"root");
    assert.deepEqual(root1,root2);
    assert.equal(cache.stats().hits,1);
    const other1 = await cache.get(store,"other");
    const rootRevision = store.getGraph("root").revision;
    const childRevision = store.getGraph("child").revision;

    assert.equal(store.updateNode({id:"b",kind:"Fact",content:"updated"}),true);
    assert.ok(store.getGraph("root").revision > rootRevision);
    assert.ok(store.getGraph("child").revision > childRevision);
    const root3 = await cache.get(store,"root");
    assert.equal(root3.nodes.find(n=>n.id==="b").content,"updated");
    const other2 = await cache.get(store,"other");
    assert.deepEqual(other1,other2);
    assert.equal(cache.stats().invalidations,1);
    assert.equal(cache.stats().staleReads,0);
  } finally { store.close(); await rm(dir,{recursive:true,force:true}); }
});

test("SQLite edge changes and nested membership changes advance ancestor revisions", async () => {
  const dir = await mkdtemp(join(tmpdir(),"brainos-revisions-"));
  const store = await new SqliteGraphBaseline(join(dir,"graph.sqlite")).open();
  try {
    store.write([{id:"a",kind:"Fact",content:"A"},{id:"b",kind:"Fact",content:"B"}],
      [{from:"a",to:"b",kind:"R",weight:1}]);
    store.createGraph({id:"root",name:"Root"});
    store.createGraph({id:"child",name:"Child"});
    store.attachNodeToGraph("child","a"); store.attachNodeToGraph("child","b");
    store.attachChildGraph("root","child");
    const before = store.getGraph("root").revision;
    store.addEdge({from:"a",to:"b",kind:"S",weight:0.5});
    assert.ok(store.getGraph("root").revision > before);
    const beforeDetach = store.getGraph("root").revision;
    store.detachNodeFromGraph("child","b");
    assert.ok(store.getGraph("root").revision > beforeDetach);
    assert.throws(()=>store.attachChildGraph("child","root"),/cycle/);
  } finally { store.close(); await rm(dir,{recursive:true,force:true}); }
});

test("failed SQLite mutation rolls back without advancing graph revisions", async () => {
  const dir = await mkdtemp(join(tmpdir(),"brainos-rollback-"));
  const store = await new SqliteGraphBaseline(join(dir,"graph.sqlite")).open();
  try {
    store.write([{id:"a",kind:"Fact",content:"A"}],[]);
    store.createGraph({id:"g",name:"G"});
    store.attachNodeToGraph("g","a");
    const revision = store.getGraph("g").revision;
    assert.throws(()=>store.addEdge({from:"a",to:"missing",kind:"R"}),/endpoint not found/);
    assert.equal(store.getGraph("g").revision,revision);
  } finally { store.close(); await rm(dir,{recursive:true,force:true}); }
});
