import { createHash } from "node:crypto";
import { buildAbstractionSummary } from "./abstraction-summary.mjs";

const fingerprint = vector => createHash("sha256").update(JSON.stringify(vector)).digest("hex");
const stable = value => {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key,stable(value[key])]));
  return value;
};

/**
 * Bounded, dependency-aware summary cache.
 * Store revisions are authoritative; TTL is only a memory-lifetime bound.
 * Entries are validated before every hit and mixed-revision builds fail closed.
 */
export class AbstractionSummaryCache {
  constructor({ maxEntries = 256, ttlMs = 300_000, maxBuildAttempts = 3 } = {}) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) throw new Error("maxEntries must be a positive integer");
    if (!Number.isFinite(ttlMs) || ttlMs < 1) throw new Error("ttlMs must be positive");
    if (!Number.isInteger(maxBuildAttempts) || maxBuildAttempts < 1 || maxBuildAttempts > 10) throw new Error("maxBuildAttempts must be between 1 and 10");
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
    this.maxBuildAttempts = maxBuildAttempts;
    this.entries = new Map();
    this.metrics = { hits: 0, misses: 0, invalidations: 0, expirations: 0, rebuilds: 0, staleReads: 0, snapshotRetries: 0 };
  }
  async get(store, graphId, bounds = {}) {
    if (!store || typeof store.getGraphRevisionVector !== "function") {
      throw new Error("store must implement getGraphRevisionVector for safe cache validation");
    }
    const key = graphId + ":" + JSON.stringify(stable(bounds));
    const existing = this.entries.get(key);
    if (existing) {
      if (Date.now() - existing.createdAt >= this.ttlMs) {
        this.entries.delete(key);
        this.metrics.expirations += 1;
      } else {
        const vector = await store.getGraphRevisionVector(existing.summary.dependencies.graphIds);
        if (fingerprint(vector) === existing.summary.graphRevision) {
          this.entries.delete(key);
          this.entries.set(key, existing);
          this.metrics.hits += 1;
          return structuredClone(existing.summary);
        }
        this.entries.delete(key);
        this.metrics.invalidations += 1;
      }
    }
    this.metrics.misses += 1;
    for (let attempt = 0; attempt < this.maxBuildAttempts; attempt += 1) {
      let summary;
      try {
        summary = await buildAbstractionSummary(store, graphId, bounds);
      } catch (error) {
        if (error?.code !== "GRAPH_CHANGED_DURING_SUMMARY") throw error;
        this.metrics.snapshotRetries += 1;
        continue;
      }
      const vector = await store.getGraphRevisionVector(summary.dependencies.graphIds);
      if (fingerprint(vector) !== summary.graphRevision) {
        this.metrics.snapshotRetries += 1;
        continue;
      }
      this.entries.set(key, { summary: structuredClone(summary), createdAt: Date.now() });
      while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value);
      this.metrics.rebuilds += 1;
      return structuredClone(summary);
    }
    throw new Error("graph changed during summary construction; refusing to cache an inconsistent snapshot");
  }
  clear() { this.entries.clear(); }
  stats() {
    let estimatedBytes = 0;
    for (const entry of this.entries.values()) estimatedBytes += Buffer.byteLength(JSON.stringify(entry.summary));
    return { ...this.metrics, entries: this.entries.size, estimatedBytes };
  }
}
