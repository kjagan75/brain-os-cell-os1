import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { PersistentKnowledgeStore } from "../src/knowledge-store.mjs";

const dir = await mkdtemp(join(tmpdir(), "brain-os-e0041-bench-"));
const filePath = join(dir, "knowledge.json");
const started = performance.now();
try {
  const store = await new PersistentKnowledgeStore({ filePath }).open();
  for (let i = 0; i < 100; i++) {
    await store.add({ id: "bench-" + i, content: "synthetic knowledge record " + i,
      metadata: { category: "benchmark", sequence: i } });
  }
  const writeMs = performance.now() - started;
  await store.close();
  const reloadStart = performance.now();
  const restored = await new PersistentKnowledgeStore({ filePath }).open();
  const reloadMs = performance.now() - reloadStart;
  const records = restored.list();
  const exactRoundTrip = records.length === 100 &&
    records.every((record, i) => record.id === "bench-" + i &&
      record.content === "synthetic knowledge record " + i && record.metadata.sequence === i);
  const result = {
    experiment: "E004.1 persistent knowledge store",
    recordsWritten: 100,
    recordsReloaded: records.length,
    exactRoundTrip,
    finalRevision: restored.revision,
    writeAndPersistMs: writeMs,
    reloadAndVerifyMs: reloadMs,
    totalMs: performance.now() - started,
    peakRssBytes: process.memoryUsage().rss,
    heapUsedBytes: process.memoryUsage().heapUsed,
    acceptance: { exactRoundTrip, revisionMatchesWrites: restored.revision === 100,
      allRecordsReloaded: records.length === 100 }
  };
  result.acceptance.passed = Object.values(result.acceptance).every(Boolean);
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  if (!result.acceptance.passed) process.exitCode = 1;
} finally {
  await rm(dir, { recursive: true, force: true });
}
