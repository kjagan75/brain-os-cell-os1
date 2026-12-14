import { setTimeout as delay } from "node:timers/promises";

/** Enable WAL mode with bounded retry for transient first-open writer contention. */
export async function enableWalMode(db, { busyTimeoutMs = 5000, maxAttempts = 6, baseDelayMs = 10 } = {}) {
  if (!db || typeof db.pragma !== "function") throw new TypeError("an open SQLite database is required");
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) throw new RangeError("maxAttempts must be between 1 and 10");
  if (!Number.isInteger(baseDelayMs) || baseDelayMs < 1 || baseDelayMs > 1000) throw new RangeError("baseDelayMs must be between 1 and 1000");
  let lastError;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const result = db.pragma("journal_mode = WAL");
      const mode = result?.[0]?.journal_mode;
      if (typeof mode !== "string" || mode.toLowerCase() !== "wal") throw new Error("SQLite did not enter WAL mode");
      return mode.toLowerCase();
    } catch (error) {
      lastError = error;
      if (error?.code !== "SQLITE_BUSY" || attempt === maxAttempts - 1) throw error;
      await delay(Math.min(baseDelayMs * (2 ** attempt), Math.max(50, Math.min(busyTimeoutMs, 500))));
    }
  }
  throw lastError ?? new Error("SQLite WAL initialization failed");
}
