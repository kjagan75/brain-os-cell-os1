import { performance } from "node:perf_hooks";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";
import { AbstractionSummaryCache } from "../src/abstraction-summary-cache.mjs";

const password = process.env.NEO4J_PASSWORD ?? "brainos-test-password";
const repetitions = Number(process.env.CACHE_BENCH_REPETITIONS ?? process.env.BENCH_REPETITIONS ?? 5);
if (!Number.isInteger(repetitions) || repetitions < 5 || repetitions > 20) throw new Error("CACHE_BENCH_REPETITIONS must be an integer between 5 and 20");
const neo = await Neo4jKnowledgeGraph.connect({password});
const now = () => performance.now();
const results = [];

async function runTrial(label,trial) {
  const prefix = "cache-" + label + "-" + Date.now().toString(36) + "-" + trial + "-";
  const dir = "/tmp/e0041g-cache-" + label + "-" + trial + "-" + process.pid;
  const sqlite = await new SqliteGraphBaseline(dir + "/graph.sqlite").open();
  const nodes = Array.from({length:250},(_,i)=>({
    id:prefix+"n"+i,kind:i%5===0?"Concept":"Fact",content:"knowledge-"+i,
    createdAt:"2026-01-01T00:00:00.000Z",metadata:{ordinal:i,group:Math.floor(i/50)}
  }));
  const edges = Array.from({length:249},(_,i)=>({
    from:prefix+"n"+i,to:prefix+"n"+(i+1),kind:i%3===0?"SUPPORTS":"RELATED_TO",
    weight:0.5+(i%5)/10,createdAt:"2026-01-02T00:00:00.000Z"
  }));
  const graphIds = ["root",...Array.from({length:5},(_,i)=>"child"+i)];
  const caches = {sqlite:new AbstractionSummaryCache(),neo4j:new AbstractionSummaryCache()};
  try {
    sqlite.write(nodes,edges);
    await neo.addNodes(nodes);
    await neo.addEdges(edges);
    for (const id of graphIds) {
      const graph = {id:prefix+id,name:id,level:id==="root"?0:1};
      sqlite.createGraph(graph);
      await neo.createGraph(graph);
    }
    for (let group=0;group<5;group++) {
      const child=prefix+"child"+group;
      for (let i=group*50;i<(group+1)*50;i++) {
        sqlite.attachNodeToGraph(child,nodes[i].id);
        await neo.attachToGraph(child,{nodeId:nodes[i].id});
      }
      sqlite.attachChildGraph(prefix+"root",child);
      await neo.attachToGraph(prefix+"root",{childGraphId:child});
    }

    const metrics = {};
    for (const [name,store] of [["sqlite",sqlite],["neo4j",neo]]) {
      let started=now();
      const cold=await caches[name].get(store,prefix+"root");
      const coldMs=now()-started;
      started=now();
      const warm=await caches[name].get(store,prefix+"root");
      const warmMs=now()-started;
      if (JSON.stringify(cold)!==JSON.stringify(warm)) throw new Error(name+" warm cache payload mismatch");
      metrics[name]={coldBuildMs:+coldMs.toFixed(3),warmHitMs:+warmMs.toFixed(3),nodes:cold.nodes.length,edges:cold.edges.length,graphs:cold.dependencies.graphIds.length};
    }

    const changed={...nodes[123],content:"knowledge-123-updated"};
    let started=now();
    sqlite.updateNode({id:changed.id,kind:changed.kind,content:changed.content,metadata:changed.metadata});
    const sqliteMutationMs=now()-started;
    started=now();
    await neo.addNodes([changed]);
    const neoMutationMs=now()-started;

    for (const [name,store] of [["sqlite",sqlite],["neo4j",neo]]) {
      started=now();
      const rebuilt=await caches[name].get(store,prefix+"root");
      const rebuildMs=now()-started;
      if (rebuilt.nodes.find(node=>node.id===changed.id)?.content!=="knowledge-123-updated") throw new Error(name+" cache served stale node content");
      started=now();
      await caches[name].get(store,prefix+"root");
      metrics[name].mutationMs=+(name==="sqlite"?sqliteMutationMs:neoMutationMs).toFixed(3);
      metrics[name].rebuildAfterMutationMs=+rebuildMs.toFixed(3);
      metrics[name].warmAfterMutationMs=+(now()-started).toFixed(3);
      metrics[name].cache=caches[name].stats();
      metrics[name].staleReads=metrics[name].cache.staleReads;
    }
    const sqliteSummary=await caches.sqlite.get(sqlite,prefix+"root");
    const neoSummary=await caches.neo4j.get(neo,prefix+"root");
    if (JSON.stringify(sqliteSummary)!==JSON.stringify(neoSummary)) throw new Error("post-mutation canonical summary parity failed");
    return metrics;
  } finally {
    sqlite.close();
    await rm(dir,{recursive:true,force:true});
    await neo.deleteNodes(nodes.map(node=>node.id));
  }
}

try {
  await runTrial("warmup",0);
  for (let i=1;i<=repetitions;i++) results.push({trial:i,...await runTrial("measured",i)});
} finally {
  await neo.close();
}

const percentile=values=>({
  samples:values.length,
  p50Ms:+[...values].sort((a,b)=>a-b)[Math.floor((values.length-1)*0.5)].toFixed(3),
  p95Ms:+[...values].sort((a,b)=>a-b)[Math.ceil((values.length-1)*0.95)].toFixed(3)
});
const summary={experiment:"E004.1G.2-summary-cache",node:process.version,platform:process.platform,arch:process.arch,
  repetitions,warmupTrials:1,generatedAt:new Date().toISOString(),results};
for(const backend of ["sqlite","neo4j"]) {
  summary[backend]={};
  for(const metric of ["coldBuildMs","warmHitMs","mutationMs","rebuildAfterMutationMs","warmAfterMutationMs"]) {
    summary[backend][metric]=percentile(results.map(row=>row[backend][metric]));
  }
  summary[backend].staleReads=results.reduce((sum,row)=>sum+row[backend].staleReads,0);
}
await mkdir("results",{recursive:true});
await writeFile("results/summary-cache-benchmark.json",JSON.stringify(summary,null,2)+"\n");
const lines=[
  "# E004.1G.2 — nested graph summary and cache comparison","",
  `Node: ${summary.node}; platform: ${summary.platform}/${summary.arch}; warm-up: 1; measured repetitions: ${repetitions}`,"",
  "| Backend | Cold build p50/p95 ms | Warm hit p50/p95 ms | Mutation p50/p95 ms | Rebuild p50/p95 ms | Post-rebuild hit p50/p95 ms | Stale reads |",
  "|---|---:|---:|---:|---:|---:|---:|"
];
for(const backend of ["sqlite","neo4j"]) {
  const x=summary[backend];
  lines.push(`| ${backend} | ${x.coldBuildMs.p50Ms}/${x.coldBuildMs.p95Ms} | ${x.warmHitMs.p50Ms}/${x.warmHitMs.p95Ms} | ${x.mutationMs.p50Ms}/${x.mutationMs.p95Ms} | ${x.rebuildAfterMutationMs.p50Ms}/${x.rebuildAfterMutationMs.p95Ms} | ${x.warmAfterMutationMs.p50Ms}/${x.warmAfterMutationMs.p95Ms} | ${x.staleReads} |`);
}
lines.push("","The fixture contains 250 nodes, 249 typed edges, one root graph and five child graphs. Every measured trial verifies canonical SQLite/Neo4j summary equality before and after a node mutation. A stale cached payload fails the benchmark. Raw trial samples and cache memory estimates are retained in summary-cache-benchmark.json.","","These are prototype measurements on a GitHub-hosted runner, not production SLAs.");
await writeFile("results/SUMMARY_CACHE_REPORT.md",lines.join("\n")+"\n");
console.log(JSON.stringify(summary,null,2));
