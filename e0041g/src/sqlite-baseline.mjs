import Database from "better-sqlite3";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export class SqliteGraphBaseline {
  constructor(filePath) { this.filePath = filePath; this.db = null; }
  async open() {
    await mkdir(dirname(this.filePath), { recursive: true });
    this.db = new Database(this.filePath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("synchronous = FULL");
    this.db.exec("CREATE TABLE IF NOT EXISTS nodes(id TEXT PRIMARY KEY, kind TEXT NOT NULL, content TEXT NOT NULL); CREATE TABLE IF NOT EXISTS edges(from_id TEXT NOT NULL, to_id TEXT NOT NULL, kind TEXT NOT NULL, weight REAL NOT NULL, PRIMARY KEY(from_id,to_id,kind)); CREATE INDEX IF NOT EXISTS edges_from ON edges(from_id);");
    return this;
  }
  write(nodes, edges) {
    const insertNode = this.db.prepare("INSERT INTO nodes(id,kind,content) VALUES(@id,@kind,@content)");
    const insertEdge = this.db.prepare("INSERT INTO edges(from_id,to_id,kind,weight) VALUES(@from,@to,@kind,@weight)");
    this.db.transaction(() => {
      for (const n of nodes) insertNode.run(n);
      for (const e of edges) insertEdge.run(e);
    })();
  }
  getNode(id) { return this.db.prepare("SELECT id,kind,content FROM nodes WHERE id=?").get(id) ?? null; }
  traverse(startId, maxDepth = 3) {
    return this.db.prepare(`WITH RECURSIVE reach(id,depth) AS (
      SELECT to_id,1 FROM edges WHERE from_id=?
      UNION ALL
      SELECT e.to_id, r.depth+1 FROM reach r JOIN edges e ON e.from_id=r.id WHERE r.depth<?
    ) SELECT DISTINCT id FROM reach ORDER BY id LIMIT 1000`).all(startId, maxDepth).map(row => row.id);
  }
  counts() {
    return { nodes: this.db.prepare("SELECT count(*) AS n FROM nodes").get().n, relationships: this.db.prepare("SELECT count(*) AS n FROM edges").get().n };
  }
  close() { this.db?.close(); this.db = null; }
}
