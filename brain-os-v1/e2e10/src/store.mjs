import { DatabaseSync } from "node:sqlite";

export function openEvidenceStore(path = ":memory:") {
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS evidence (
    id TEXT PRIMARY KEY, payload TEXT NOT NULL
  )`);
  return {
    save(id, value) {
      db.prepare("INSERT OR REPLACE INTO evidence(id,payload) VALUES(?,?)")
        .run(id, JSON.stringify(value));
    },
    load(id) {
      const row = db.prepare("SELECT payload FROM evidence WHERE id=?").get(id);
      return row ? JSON.parse(row.payload) : null;
    },
    close() { db.close(); }
  };
}
