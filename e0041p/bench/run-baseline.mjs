import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { PersistentKnowledgeStore } from "../../e0041/src/knowledge-store.mjs";

const sizes = [100, 500, 1000];
const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] ?? 0;
};
const memory = () => ({ rssBytes: process.memoryUsage().rss, heapUsedBytes: process.memoryUsage().heapUsed });
const results = [];
for (const count of sizes) {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-e0041p-"));
  const filePath = join(dir, "knowledge.json");
  try {
    const store = await new PersistentKnowledgeStore({ filePath }).open();
    const latencies = [];
    const started = performance.now();
    for (let i = 0; i < count; i++) {
      const t0 = performance.now();
      await store.add({
        id: `record-${i}`,
        content: `Production-like knowledge record ${i}: ${"x".repeat(256)}`,
        metadata: { kind: i % 4 === 0 ? "observation" : "inference", source: "benchmark", sequence: i,
          tags: ["architecture", "persistence"], attributes: { confidence: 0.8, version: 1 } }
      });
      latencies.push(performance.now() - t0);
    }
    const writeMs = performance.now() - started;
    const fileBytes = (await stat(filePath)).size;
    const readStart = performance.now();
    for (let i = 0; i < Math.min(count, 100); i++) {
      const record = store.get(`record-${(i * 97) % count}`);
      if (!record) throw new Error("point read failed");
    }
    const pointRead100Ms = performance.now() - readStart;
    const scanStart = performance.now();
    const listed = store.list();
    const fullScanMs = performance.now() - scanStart;
    if (listed.length !== count || listed.some((r, i) => r.id !== `record-${i}`)) {
      throw new Error("in-memory verification failed");
    }
    const revision = store.revision;
    await store.close();
    const reopenStart = performance.now();
    const reopened = await new PersistentKnowledgeStore({ filePath }).open();
    const reopenMs = performance.now() - reopenStart;
    const restored = reopened.list();
    const exactRoundTrip = restored.length === count && restored.every((r, i) =>
      r.id === `record-${i}` && r.metadata.sequence === i && r.content.endsWith("x".repeat(256)));
    if (!exactRoundTrip || reopened.revision !== count || revision !== count) {
      throw new Error("durable round-trip verification failed");
    }
    results.push({
      records: count, writeMs, writesPerSecond: count / (writeMs / 1000),
      writeLatencyMs: { p50: percentile(latencies, 0.50), p95: percentile(latencies, 0.95),
        max: Math.max(...latencies) },
      snapshotBytes: fileBytes, pointRead100Ms, fullScanMs, reopenMs,
      exactRoundTrip, revision: reopened.revision, memory: memory()
    });
    await reopened.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
const output = { experiment: "E004.1P baseline JSON persistence", node: process.version,
  platform: process.platform, arch: process.arch, sizes, results, acceptance: results.length === sizes.length &&
    results.every(r => r.exactRoundTrip && r.revision === r.records) };
process.stdout.write(JSON.stringify(output, null, 2) + "\n");
if (!output.acceptance) process.exitCode = 1;
