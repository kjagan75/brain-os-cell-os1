import { performance } from "node:perf_hooks";
import { mkdir, writeFile } from "node:fs/promises";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";

const password = process.env.NEO4J_PASSWORD ?? "brainos-test-password";
const sizes = (process.env.BENCH_SIZES ?? "1000,10000").split(",").map(Number);
const now = () => performance.now();
const percentile = (values, p) => [...values].sort((a,b)=>a-b)[Math.min(values.length-1, Math.ceil(values.length*p)-1)];
const makeData = size => {
  const nodes = Array.from({length:size}, (_,i)=>({id:"n"+i,kind:i%5===0?"Observation":"Concept",content:"synthetic knowledge node "+i}));
  const edges = [];
  for (let i=0;i<size;i++) for (let j=1;j<=3;j++) edges.push({from:"n"+i,to:"n"+((i+j)%size),kind:j===1?"RELATED_TO":"SUPPORTS",weight:1});
  return {nodes,edges};
};
const results = [];
const neo = await Neo4jKnowledgeGraph.connect({password});
try {
  for (const size of sizes) {
    const {nodes,edges}=makeData(size);
    const sqlite = await new SqliteGraphBaseline("/tmp/e0041g-"+size+".sqlite").open();
    const neoStart=now();
    await neo.addNodes(nodes,{batchSize:500});
    await neo.addEdges(edges,{batchSize:1000});
    const neoWriteMs=now()-neoStart;
    const neoCounts=await neo.counts();
    if(neoCounts.nodes!==size||neoCounts.relationships!==edges.length) throw new Error("Neo4j count verification failed at "+size);
    const sqliteStart=now(); sqlite.write(nodes,edges); const sqliteWriteMs=now()-sqliteStart;
    const sqliteCounts=sqlite.counts();
    if(sqliteCounts.nodes!==size||sqliteCounts.relationships!==edges.length) throw new Error("SQLite count verification failed at "+size);
    const starts=Array.from({length:50},(_,i)=>"n"+((i*97)%size));
    const neoTraversal=[],sqliteTraversal=[];
    for(const id of starts){let t=now();await neo.traverse(id,{maxDepth:3});neoTraversal.push(now()-t);t=now();sqlite.traverse(id,3);sqliteTraversal.push(now()-t);}
    const pointIds=Array.from({length:200},(_,i)=>"n"+((i*37)%size));
    const neoPoint=[],sqlitePoint=[];
    for(const id of pointIds){let t=now();await neo.getNode(id);neoPoint.push(now()-t);t=now();sqlite.getNode(id);sqlitePoint.push(now()-t);}
    results.push({
      size,relationships:edges.length,
      neo4j:{writeMs:+neoWriteMs.toFixed(3),traversalP50Ms:+percentile(neoTraversal,.5).toFixed(3),traversalP95Ms:+percentile(neoTraversal,.95).toFixed(3),pointReadP50Ms:+percentile(neoPoint,.5).toFixed(3),pointReadP95Ms:+percentile(neoPoint,.95).toFixed(3),counts:neoCounts},
      sqlite:{writeMs:+sqliteWriteMs.toFixed(3),traversalP50Ms:+percentile(sqliteTraversal,.5).toFixed(3),traversalP95Ms:+percentile(sqliteTraversal,.95).toFixed(3),pointReadP50Ms:+percentile(sqlitePoint,.5).toFixed(3),pointReadP95Ms:+percentile(sqlitePoint,.95).toFixed(3),counts:sqliteCounts}
    });
    sqlite.close();
    const sessionCleanup=await neo.traverse("n0",{maxDepth:1}).catch(()=>[]);
    // The benchmark database is fresh for each CI job; dataset IDs are size-specific to avoid cross-size collisions.
  }
} finally { await neo.close(); }
const report={experiment:"E004.1G",node:process.version,platform:process.platform,arch:process.arch,neo4jImage:process.env.NEO4J_IMAGE??"neo4j:5.26-community",generatedAt:new Date().toISOString(),memory:{rss:process.memoryUsage().rss,heapUsed:process.memoryUsage().heapUsed},results};
await mkdir("e0041g/results",{recursive:true});
await writeFile("e0041g/results/benchmark.json",JSON.stringify(report,null,2)+"\n");
const lines=["# E004.1G benchmark results","",`Node: ${report.node}; platform: ${report.platform}/${report.arch}; Neo4j: ${report.neo4jImage}`,"","| Nodes | Backend | Write ms | Traversal p50 ms | Traversal p95 ms | Point p50 ms | Point p95 ms |","|---:|---|---:|---:|---:|---:|---:|"];
for(const r of results) for(const [name,m] of Object.entries({Neo4j:r.neo4j,SQLite:r.sqlite})) lines.push(`| ${r.size} | ${name} | ${m.writeMs} | ${m.traversalP50Ms} | ${m.traversalP95Ms} | ${m.pointReadP50Ms} | ${m.pointReadP95Ms} |`);
lines.push("",`Process RSS: ${report.memory.rss} bytes; heap: ${report.memory.heapUsed} bytes.`,"","Measurements are from a GitHub-hosted Linux runner. They are comparative prototype measurements, not production SLAs.");
await writeFile("e0041g/results/REPORT.md",lines.join("\n")+"\n");
console.log(JSON.stringify(report,null,2));
