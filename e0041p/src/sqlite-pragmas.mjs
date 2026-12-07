/**
 * Enable WAL safely when multiple BRAIN-OS processes open the same database.
 * A second opener may race the first while it changes journal mode; retry
 * SQLITE_BUSY and re-check the mode before attempting the write pragma again.
 */
export async function enableWalMode(db, { maxAttempts = 8, baseDelayMs = 25 } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const current = db.pragma("journal_mode", { simple: true });
      if (String(current).toLowerCase() === "wal") return "wal";
      db.pragma("journal_mode = WAL");
      return "wal";
    } catch (error) {
      if (error.code !== "SQLITE_BUSY" || attempt >= maxAttempts) throw error;
      await new Promise(resolve => setTimeout(resolve, baseDelayMs * (2 ** attempt)));
    }
  }
}
