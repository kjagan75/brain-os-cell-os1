import { performance } from "node:perf_hooks";
import { mkdir, writeFile } from "node:fs/promises";
import { Neo4jKnowledgeGraph } from "../src/neo4j-knowledge-graph.mjs";
import { SqliteGraphBaseline } from "../src/sqlite-baseline.mjs";
import { makeGraphDataset } from "./graph-fixtures.mjs";

const password = process.env.NEO4J_PASSWORD ?? "brainos-test-password";
const sizes = (process.env.BENCH_SIZES ?? "1000,10000").split(",").map(Number);
const repetitions = Number(process.env.BENCH_REPETITIONS ?? 5);
const now = () => performance.now();
const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.ceil(values.length * p) - 1)];
const summarize = values => ({
  samples: values.length,
  p50Ms: +percentile(values, 0.5).toFixed(3),
  p95Ms: +percentile(values, 0.95).toFixed(3)
});
if (!Number.isInteger(repetitions) || repetitions < 5 || repetitions > 20) {
  throw new Error("BENCH_REPETITIONS must be an integer between 5 and 20");
}

const results = [];
const neo = await Neo4jKnowledgeGraph.connect({ password });
try {
  for (const size of sizes) {
    for (const density of ["sparse", "dense"]) {
      const fixture = makeGraphDataset({ size, density, seed: 41001, prefix: "n" + size + "_" });
      const { nodes, edges, metadata } = fixture;
      const starts = Array.from({ length: 50 }, (_, i) => "n" + size + "_" + ((i * 97) % size));
      const pointIds = Array.from({ length: 200 }, (_, i) => "n" + size + "_" + ((i * 37) % size));

      const runTrial = async trialLabel => {
        const sqlitePath = "/tmp/e0041g-" + size + "-" + density + "-" + process.pid + "-" + trialLabel + "-" + Date.now() + ".sqlite";
        const sqlite = await new SqliteGraphBaseline(sqlitePath).open();
        try {
          const neoStart = now();
          const neoNodeWrite = await neo.addNodes(nodes, { batchSize: 500 });
          const neoEdgeWrite = await neo.addEdges(edges, { batchSize: 1000 });
          const neoWriteMs = now() - neoStart;
          const neoCounts = await neo.counts();
          if (neoCounts.nodes !== size || neoCounts.relationships !== edges.length) {
            throw new Error("Neo4j count verification failed: " + JSON.stringify(neoCounts));
          }

          const sqliteStart = now();
          const sqliteWrite = sqlite.write(nodes, edges, { nodeBatchSize: 500, edgeBatchSize: 1000 });
          const sqliteWriteMs = now() - sqliteStart;
          const sqliteCounts = sqlite.counts();
          if (sqliteCounts.nodes !== size || sqliteCounts.relationships !== edges.length) {
            throw new Error("SQLite count verification failed: " + JSON.stringify(sqliteCounts));
          }
          if (neoNodeWrite.transactions !== sqliteWrite.nodeTransactions ||
              neoEdgeWrite.transactions !== sqliteWrite.edgeTransactions) {
            throw new Error("Write transaction parity failed for " + size + "/" + density);
          }

          const traversalSamples = {};
          for (const depth of [1, 3, 6]) {
            const neoSamples = [], sqliteSamples = [];
            for (const id of starts) {
              let started = now();
              const neoResult = await neo.traverse(id, { maxDepth: depth });
              neoSamples.push(now() - started);
              started = now();
              const sqliteResult = sqlite.traverse(id, depth);
              sqliteSamples.push(now() - started);
              if (JSON.stringify(neoResult) !== JSON.stringify(sqliteResult)) {
                throw new Error("Traversal parity failed for " + id + " at depth " + depth);
              }
            }
            traversalSamples[depth] = { neo4j: neoSamples, sqlite: sqliteSamples };
          }

          const pointSamples = { neo4j: [], sqlite: [] };
          for (const id of pointIds) {
            let started = now();
            const neoNode = await neo.getNode(id);
            pointSamples.neo4j.push(now() - started);
            started = now();
            const sqliteNode = sqlite.getNode(id);
            pointSamples.sqlite.push(now() - started);
            if (JSON.stringify(neoNode) !== JSON.stringify(sqliteNode)) {
              throw new Error("Point-read parity failed for " + id);
            }
          }

          return {
            label: trialLabel,
            writes: {
              neo4j: { latencyMs: +neoWriteMs.toFixed(3), nodeTransactions: neoNodeWrite.transactions, edgeTransactions: neoEdgeWrite.transactions },
              sqlite: { latencyMs: +sqliteWriteMs.toFixed(3), nodeTransactions: sqliteWrite.nodeTransactions, edgeTransactions: sqliteWrite.edgeTransactions }
            },
            traversalSamples,
            pointReadSamples: pointSamples,
            counts: { neo4j: neoCounts, sqlite: sqliteCounts }
          };
        } finally {
          sqlite.close();
          await neo.deleteNodes(nodes.map(node => node.id));
        }
      };

      const warmup = await runTrial("warmup");
      const trials = [];
      for (let repetition = 1; repetition <= repetitions; repetition += 1) {
        trials.push(await runTrial("trial-" + repetition));
      }

      const allTraversal = {};
      for (const depth of [1, 3, 6]) {
        allTraversal[depth] = {};
        for (const backend of ["neo4j", "sqlite"]) {
          const samples = trials.flatMap(trial => trial.traversalSamples[depth][backend]);
          allTraversal[depth][backend] = summarize(samples);
        }
      }
      const allPointReads = {};
      for (const backend of ["neo4j", "sqlite"]) {
        allPointReads[backend] = summarize(trials.flatMap(trial => trial.pointReadSamples[backend]));
      }

      results.push({
        size,
        density,
        seed: metadata.seed,
        degreeDistribution: metadata.degreeDistribution,
        edgeTypeCounts: metadata.edgeTypeCounts,
        relationships: edges.length,
        warmup: { executed: true, excludedFromSummary: true, writeMs: warmup.writes },
        repetitions: trials.length,
        writeSummary: {
          neo4j: summarize(trials.map(trial => trial.writes.neo4j.latencyMs)),
          sqlite: summarize(trials.map(trial => trial.writes.sqlite.latencyMs))
        },
        traversalSummary: allTraversal,
        pointReadSummary: allPointReads,
        transactionParity: trials.every(trial =>
          trial.writes.neo4j.nodeTransactions === trial.writes.sqlite.nodeTransactions &&
          trial.writes.neo4j.edgeTransactions === trial.writes.sqlite.edgeTransactions
        ),
        trials
      });
    }
  }
} finally {
  await neo.close();
}

const report = {
  experiment: "E004.1G.1",
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  neo4jImage: process.env.NEO4J_IMAGE ?? "neo4j:5.26-community",
  repetitions,
  generatedAt: new Date().toISOString(),
  memory: { rss: process.memoryUsage().rss, heapUsed: process.memoryUsage().heapUsed },
  results
};
await mkdir("results", { recursive: true });
await writeFile("results/benchmark.json", JSON.stringify(report, null, 2) + "\n");

const lines = [
  "# E004.1G.1 fair graph-backend comparison",
  "",
  `Node: ${report.node}; platform: ${report.platform}/${report.arch}; Neo4j: ${report.neo4jImage}`,
  `Warm-up: one per workload; measured repetitions: ${repetitions}`,
  "",
  "| Nodes | Density | Backend | Write p50 ms | Write p95 ms | 1-hop p50/p95 ms | 3-hop p50/p95 ms | 6-hop p50/p95 ms | Point p50/p95 ms |",
  "|---:|---|---|---:|---:|---:|---:|---:|---:|"
];
for (const result of results) {
  for (const backend of ["neo4j", "sqlite"]) {
    const write = result.writeSummary[backend];
    const hop = depth => result.traversalSummary[depth][backend];
    const point = result.pointReadSummary[backend];
    lines.push(`| ${result.size} | ${result.density} | ${backend} | ${write.p50Ms} | ${write.p95Ms} | ${hop(1).p50Ms}/${hop(1).p95Ms} | ${hop(3).p50Ms}/${hop(3).p95Ms} | ${hop(6).p50Ms}/${hop(6).p95Ms} | ${point.p50Ms}/${point.p95Ms} |`);
  }
}
lines.push(
  "",
  `Process RSS: ${report.memory.rss} bytes; heap: ${report.memory.heapUsed} bytes.`,
  "",
  "Raw per-trial samples are retained in benchmark.json. Each trial uses a freshly reset dataset. Exact point-read and traversal parity plus equal write transaction counts are enforced.",
  "",
  "Measurements are from a GitHub-hosted Linux runner. They are comparative prototype measurements, not production SLAs."
);
await writeFile("results/REPORT.md", lines.join("\n") + "\n");
console.log(JSON.stringify(report, null, 2));
