import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";
import { buildAbstractionSummary } from "../src/abstraction-summary.mjs";

test("SQLite implements the graph abstraction snapshot contract", async () => {
  const dir = await mkdtemp(join(tmpdir(), "brainos-e0041g-"));
  const store = await new SqliteGraphBaseline(join(dir, "graph.sqlite")).open();
  try {
    store.write(
      [
        { id:"a",kind:"Fact",content:"A",metadata:{source:"test"} },
        { id:"b",kind:"Fact",content:"B" },
        { id:"c",kind:"Concept",content:"C" }
      ],
      [
        { from:"a",to:"b",kind:"SUPPORTS",weight:0.9 },
        { from:"b",to:"c",kind:"DERIVED_FROM",weight:0.8 }
      ]
    );
    store.createGraph({ id:"root",name:"Root",level:0 });
    store.createGraph({ id:"child",name:"Child",level:1 });
    store.attachNodeToGraph("root","a");
    store.attachNodeToGraph("root","b");
    store.attachNodeToGraph("child","b");
    store.attachNodeToGraph("child","c");
    store.attachChildGraph("root","child");

    const graph = store.getGraph("root");
    const contents = store.getGraphContents("root");
    assert.equal(graph.revision,3);
    assert.deepEqual(contents.nodes.map(n=>n.id),["a","b"]);
    assert.deepEqual(contents.edges.map(e=>e.kind),["SUPPORTS"]);
    assert.deepEqual(contents.childGraphs,[{id:"child",name:"Child",level:1}]);

    const summary = await buildAbstractionSummary(store,"root");
    assert.deepEqual(summary.dependencies.graphIds,["child","root"]);
    assert.deepEqual(summary.dependencies.nodeIds,["a","b","c"]);
    assert.deepEqual(summary.dependencies.edgeIds,["a|SUPPORTS|b","b|DERIVED_FROM|c"]);
    assert.equal(summary.truncated,false);

    store.attachNodeToGraph("child","b");
    assert.equal(store.getGraph("child").revision,2);
  } finally {
    store.close();
    await rm(dir,{recursive:true,force:true});
  }
});
