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


test("SQLite edge update/delete, graph metadata and nested detach invalidate dependent summaries", async () => {
  const dir = await mkdtemp(join(tmpdir(),"brainos-full-mutations-"));
  const store = await new SqliteGraphBaseline(join(dir,"graph.sqlite")).open();
  const cache = new AbstractionSummaryCache();
  try {
    store.write(
      ["a","b","x"].map(id=>({id,kind:"Fact",content:id})),
      [{from:"a",to:"b",kind:"SUPPORTS",weight:1}]
    );
    for (const [id,name,level] of [["root","Root",0],["child","Child",1],["grand","Grand",2],["other","Other",0]]) {
      store.createGraph({id,name,level});
    }
    store.attachNodeToGraph("grand","a");
    store.attachNodeToGraph("grand","b");
    store.attachChildGraph("child","grand");
    store.attachChildGraph("root","child");
    store.attachNodeToGraph("other","x");

    const initial = await cache.get(store,"root");
    const unrelated = await cache.get(store,"other");
    const rootRevision = store.getGraph("root").revision;
    assert.equal(store.updateEdge({from:"a",to:"b",kind:"SUPPORTS",weight:0.25}),true);
    assert.ok(store.getGraph("root").revision > rootRevision);
    const changed = await cache.get(store,"root");
    assert.equal(changed.edges.find(e=>e.kind==="SUPPORTS").weight,0.25);
    assert.equal(cache.stats().staleReads,0);

    const beforeDelete = store.getGraph("root").revision;
    assert.equal(store.deleteNodes(["a"]),1);
    assert.ok(store.getGraph("root").revision > beforeDelete);
    const withoutNode = await cache.get(store,"root");
    assert.equal(withoutNode.nodes.some(n=>n.id==="a"),false);

    const beforeMetadata = store.getGraph("root").revision;
    assert.equal(store.updateGraph({id:"child",name:"Child v2",level:1}),true);
    assert.ok(store.getGraph("root").revision > beforeMetadata);
    const renamed = await cache.get(store,"root");
    assert.equal(renamed.childGraphs.find(g=>g.id==="child").name,"Child v2");

    assert.equal(store.deleteEdge({from:"a",to:"b",kind:"SUPPORTS"}),true);
    const deleted = await cache.get(store,"root");
    assert.equal(deleted.edges.some(e=>e.kind==="SUPPORTS"),false);

    const beforeDetach = store.getGraph("root").revision;
    assert.equal(store.detachNodeFromGraph("grand","b"),true);
    assert.ok(store.getGraph("root").revision > beforeDetach);
    const beforeChildDetach = store.getGraph("root").revision;
    assert.equal(store.detachChildGraph("child","grand"),true);
    assert.ok(store.getGraph("root").revision > beforeChildDetach);

    const unrelatedAgain = await cache.get(store,"other");
    assert.deepEqual(unrelatedAgain,unrelated);
    assert.equal(cache.stats().staleReads,0);
    assert.ok(cache.stats().invalidations >= 3);
    assert.notDeepEqual(initial,deleted);
  } finally { store.close(); await rm(dir,{recursive:true,force:true}); }
});


test("cache retries rather than publishing a mixed-revision snapshot during concurrent mutation", async () => {
  let revision = 1;
  let content = "before";
  let mutateDuringFirstRead = true;
  const store = {
    async getGraph(id) { return {id,name:"Root",level:0,revision}; },
    async getGraphContents() {
      const snapshot = {nodes:[{id:"fact",kind:"Fact",content,metadata:{}}],edges:[],childGraphs:[]};
      if (mutateDuringFirstRead) {
        mutateDuringFirstRead = false;
        content = "after";
        revision += 1;
      }
      return snapshot;
    },
    async getGraphRevisionVector(ids) { return [...ids].sort().map(id=>[id,revision]); }
  };
  const cache = new AbstractionSummaryCache({maxBuildAttempts:3});
  const summary = await cache.get(store,"root");
  assert.equal(summary.nodes[0].content,"after");
  assert.equal(cache.stats().snapshotRetries,1);
  assert.equal(cache.stats().staleReads,0);
});


test("SQLite adapter rejects a concurrent mixed-revision snapshot and cache retries", async () => {
  const dir = await mkdtemp(join(tmpdir(),"brainos-sqlite-snapshot-"));
  const store = await new SqliteGraphBaseline(join(dir,"graph.sqlite")).open();
  try {
    store.write([{id:"snapshot-node",kind:"Fact",content:"before"}],[]);
    store.createGraph({id:"snapshot-root",name:"Root"});
    store.createGraph({id:"snapshot-child",name:"Child"});
    store.attachNodeToGraph("snapshot-child","snapshot-node");
    store.attachChildGraph("snapshot-root","snapshot-child");
    let mutate = true;
    const wrapped = {
      getGraph: id => store.getGraph(id),
      getGraphRevisionVector: ids => store.getGraphRevisionVector(ids),
      getGraphContents(id) {
        const contents = store.getGraphContents(id);
        if (id === "snapshot-child" && mutate) {
          mutate = false;
          store.updateNode({id:"snapshot-node",kind:"Fact",content:"after"});
        }
        return contents;
      }
    };
    const cache = new AbstractionSummaryCache({maxBuildAttempts:3});
    const summary = await cache.get(wrapped,"snapshot-root");
    assert.equal(summary.nodes.find(n=>n.id==="snapshot-node").content,"after");
    assert.equal(cache.stats().snapshotRetries,1);
    assert.equal(cache.stats().staleReads,0);
  } finally { store.close(); await rm(dir,{recursive:true,force:true}); }
});
