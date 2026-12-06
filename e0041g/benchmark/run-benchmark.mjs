import { performance } from "node:perf_hooks";
import { mkdir, writeFile } from "node:fs/promises";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";
import { makeGraphDataset } from "./graph-fixtures.mjs";

const password = process.env.NEO4J_PASSWORD ?? "brainos-test-password";
const sizes = (process.env.BENCH_SIZES ?? "1000,10000").split(",").map(Number);
const now = () => performance.now();
const percentile = (values, p) => [...values].sort((a,b)=>a-b)[Math.min(values.length-1, Math.ceil(values.length*p)-1)];
const results = [];
const neo = await Neo4jKnowledgeGraph.connect({password});
try {
  for (const size of sizes) for (const density of ["sparse", "dense"]) {
    const {nodes,edges,metadata}=makeGraphDataset({size,density,seed:41001,prefix:"n"+size+"_"+});
    const sqlite = await new SqliteGraphBaseline("/tmp/e0041g-"+size+"-"+density+"-"+process.pid+"-"+Date.now()+".sqlite").open();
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
    const traversalByDepth={};
    for(const depth of [1,3,6]){
      const neoSamples=[],sqliteSamples=[];
      for(const id of starts){
        let t=now();const neoResult=await neo.traverse(id,{maxDepth:depth});neoSamples.push(now()-t);
        t=now();const sqliteResult=sqlite.traverse(id,depth);sqliteSamples.push(now()-t);
        if(JSON.stringify(neoResult)!==JSON.stringify(sqliteResult)) throw new Error("Traversal parity failed for "+id+" at depth "+depth);
      }
      traversalByDepth[depth]={
        neo4j:{p50Ms:+percentile(neoSamples,.5).toFixed(3),p95Ms:+percentile(neoSamples,.95).toFixed(3)},
        sqlite:{p50Ms:+percentile(sqliteSamples,.5).toFixed(3),p95Ms:+percentile(sqliteSamples,.95).toFixed(3)}
      };
    }
    const pointIds=Array.from({length:200},(_,i)=>"n"+size+"_"+((i*37)%size));
    const neoPoint=[],sqlitePoint=[];
    for(const id of pointIds){let t=now();const neoNode=await neo.getNode(id);neoPoint.push(now()-t);t=now();const sqliteNode=sqlite.getNode(id);sqlitePoint.push(now()-t);if(JSON.stringify(neoNode)!==JSON.stringify(sqliteNode))throw new Error("Point-read parity failed for "+id);}
    results.push({
      size,density,seed:metadata.seed,degreeDistribution:metadata.degreeDistribution,edgeTypeCounts:metadata.edgeTypeCounts,relationships:edges.length,
      writeTransactions:{neo4j:{nodes:neoNodeWrite.transactions,edges:neoEdgeWrite.transactions,total:neoNodeWrite.transactions+neoEdgeWrite.transactions},sqlite:{nodes:sqliteWrite.nodeTransactions,edges:sqliteWrite.edgeTransactions,total:sqliteWrite.totalTransactions}},
      traversalByDepth,\n      neo4j:{writeMs:+neoWriteMs.toFixed(3),traversalP50Ms:traversalByDepth[3].neo4j.p50Ms,traversalP95Ms:traversalByDepth[3].neo4j.p95Ms,pointReadP50Ms:+percentile(neoPoint,.5).toFixed(3),pointReadP95Ms:+percentile(neoPoint,.95).toFixed(3),counts:neoCounts},
      sqlite:{writeMs:+sqliteWriteMs.toFixed(3),traversalP50Ms:traversalByDepth[3].sqlite.p50Ms,traversalP95Ms:traversalByDepth[3].sqlite.p95Ms,pointReadP50Ms:+percentile(sqlitePoint,.5).toFixed(3),pointReadP95Ms:+percentile(sqlitePoint,.95).toFixed(3),counts:sqliteCounts}
    });
    sqlite.close();
    await neo.deleteNodes(nodes.map(node => node.id));
  }
} finally { await neo.close(); }
const report={experiment:"E004.1G",node:process.version,platform:process.platform,arch:process.arch,neo4jImage:process.env.NEO4J_IMAGE??"neo4j:5.26-community",generatedAt:new Date().toISOString(),memory:{rss:process.memoryUsage().rss,heapUsed:process.memoryUsage().heapUsed},results};
await mkdir("results",{recursive:true});
await writeFile("results/benchmark.json",JSON.stringify(report,null,2)+"\n");
const lines=["# E004.1G benchmark results","",`Node: ${report.node}; platform: ${report.platform}/${report.arch}; Neo4j: ${report.neo4jImage}`,"","| Nodes | Density | Backend | Write ms | Traversal p50 ms (3-hop) | Traversal p95 ms (3-hop) | Point p50 ms | Point p95 ms |","|---:|---|---|---:|---:|---:|---:|---:|"];
for(const r of results) for(const [name,m] of Object.entries({Neo4j:r.neo4j,SQLite:r.sqlite})) lines.push(`| ${r.size} | ${r.density} | ${name} | ${m.writeMs} | ${m.traversalP50Ms} | ${m.traversalP95Ms} | ${m.pointReadP50Ms} | ${m.pointReadP95Ms} |`);
lines.push("",`Process RSS: ${report.memory.rss} bytes; heap: ${report.memory.heapUsed} bytes.`,"","Measurements are from a GitHub-hosted Linux runner. They are comparative prototype measurements, not production SLAs.");
await writeFile("results/REPORT.md",lines.join("\n")+"\n");
console.log(JSON.stringify(report,null,2));
