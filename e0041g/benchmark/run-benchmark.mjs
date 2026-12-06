import { performance } from "node:perf_hooks";
import { mkdir, writeFile } from "node:fs/promises";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";

const password = process.env.NEO4J_PASSWORD ?? "brainos-test-password";
const sizes = (process.env.BENCH_SIZES ?? "1000,10000").split(",").map(Number);
const now = () => performance.now();
const percentile = (values, p) => [...values].sort((a,b)=>a-b)[Math.min(values.length-1, Math.ceil(values.length*p)-1)];
const makeData = size => {
  const prefix = "n" + size + "_";
  const nodes = Array.from({length:size}, (_,i)=>({id:prefix+i,kind:i%5===0?"Observation":"Concept",content:"synthetic knowledge node "+i,createdAt:"2026-01-01T00:00:00.000Z",metadata:{ordinal:i,seed:41001}}));
  const edges = [];
  for (let i=0;i<size;i++) for (let j=1;j<=3;j++) edges.push({from:prefix+i,to:prefix+((i+j)%size),kind:j===1?"RELATED_TO":"SUPPORTS",weight:1,createdAt:"2026-01-02T00:00:00.000Z"});
  return {nodes,edges};
};
const results = [];
const neo = await Neo4jKnowledgeGraph.connect({password});
try {
  for (const size of sizes) {
    const {nodes,edges}=makeData(size);
    const sqlite = await new SqliteGraphBaseline("/tmp/e0041g-"+size+"-"+process.pid+"-"+Date.now()+".sqlite").open();
    const neoStart=now();
    const neoNodeWrite = await neo.addNodes(nodes,{batchSize:500});
    const neoEdgeWrite = await neo.addEdges(edges,{batchSize:1000});
    const neoWriteMs=now()-neoStart;
    const neoCounts=await neo.counts();
    if(neoCounts.nodes!==size||neoCounts.relationships!==edges.length) throw new Error("Neo4j count verification failed at "+size+": "+JSON.stringify(neoCounts));
    const sqliteStart=now(); const sqliteWrite = sqlite.write(nodes,edges,{nodeBatchSize:500,edgeBatchSize:1000}); const sqliteWriteMs=now()-sqliteStart;
    if (neoNodeWrite.transactions !== sqliteWrite.nodeTransactions || neoEdgeWrite.transactions !== sqliteWrite.edgeTransactions) throw new Error("Write transaction parity failed at "+size);
    const sqliteCounts=sqlite.counts();
    if(sqliteCounts.nodes!==size||sqliteCounts.relationships!==edges.length) throw new Error("SQLite count verification failed at "+size);
    const starts=Array.from({length:50},(_,i)=>"n"+size+"_"+((i*97)%size));
    const neoTraversal=[],sqliteTraversal=[];
    for(const id of starts){let t=now();await neo.traverse(id,{maxDepth:3});neoTraversal.push(now()-t);t=now();sqlite.traverse(id,3);sqliteTraversal.push(now()-t);}
    const pointIds=Array.from({length:200},(_,i)=>"n"+size+"_"+((i*37)%size));
    const neoPoint=[],sqlitePoint=[];
    for(const id of pointIds){let t=now();const neoNode=await neo.getNode(id);neoPoint.push(now()-t);t=now();const sqliteNode=sqlite.getNode(id);sqlitePoint.push(now()-t);if(JSON.stringify(neoNode)!==JSON.stringify(sqliteNode))throw new Error("Point-read parity failed for "+id);}
    results.push({
      size,relationships:edges.length,
      writeTransactions:{neo4j:{nodes:neoNodeWrite.transactions,edges:neoEdgeWrite.transactions,total:neoNodeWrite.transactions+neoEdgeWrite.transactions},sqlite:{nodes:sqliteWrite.nodeTransactions,edges:sqliteWrite.edgeTransactions,total:sqliteWrite.totalTransactions}},
      neo4j:{writeMs:+neoWriteMs.toFixed(3),traversalP50Ms:+percentile(neoTraversal,.5).toFixed(3),traversalP95Ms:+percentile(neoTraversal,.95).toFixed(3),pointReadP50Ms:+percentile(neoPoint,.5).toFixed(3),pointReadP95Ms:+percentile(neoPoint,.95).toFixed(3),counts:neoCounts},
      sqlite:{writeMs:+sqliteWriteMs.toFixed(3),traversalP50Ms:+percentile(sqliteTraversal,.5).toFixed(3),traversalP95Ms:+percentile(sqliteTraversal,.95).toFixed(3),pointReadP50Ms:+percentile(sqlitePoint,.5).toFixed(3),pointReadP95Ms:+percentile(sqlitePoint,.95).toFixed(3),counts:sqliteCounts}
    });
    sqlite.close();
    await neo.deleteNodes(nodes.map(node => node.id));
  }
} finally { await neo.close(); }
const report={experiment:"E004.1G",node:process.version,platform:process.platform,arch:process.arch,neo4jImage:process.env.NEO4J_IMAGE??"neo4j:5.26-community",generatedAt:new Date().toISOString(),memory:{rss:process.memoryUsage().rss,heapUsed:process.memoryUsage().heapUsed},results};
await mkdir("results",{recursive:true});
await writeFile("results/benchmark.json",JSON.stringify(report,null,2)+"\n");
const lines=["# E004.1G benchmark results","",`Node: ${report.node}; platform: ${report.platform}/${report.arch}; Neo4j: ${report.neo4jImage}`,"","| Nodes | Backend | Write ms | Traversal p50 ms | Traversal p95 ms | Point p50 ms | Point p95 ms |","|---:|---|---:|---:|---:|---:|---:|"];
for(const r of results) for(const [name,m] of Object.entries({Neo4j:r.neo4j,SQLite:r.sqlite})) lines.push(`| ${r.size} | ${name} | ${m.writeMs} | ${m.traversalP50Ms} | ${m.traversalP95Ms} | ${m.pointReadP50Ms} | ${m.pointReadP95Ms} |`);
lines.push("",`Process RSS: ${report.memory.rss} bytes; heap: ${report.memory.heapUsed} bytes.`,"","Measurements are from a GitHub-hosted Linux runner. They are comparative prototype measurements, not production SLAs.");
await writeFile("results/REPORT.md",lines.join("\n")+"\n");
console.log(JSON.stringify(report,null,2));
