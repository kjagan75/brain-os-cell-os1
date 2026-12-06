import Database from "better-sqlite3";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const cloneJson = value => JSON.parse(JSON.stringify(value));
const chunks = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

export class SqliteGraphBaseline {
  constructor(filePath) { this.filePath = filePath; this.db = null; }
  async open() {
    await mkdir(dirname(this.filePath), { recursive: true });
    this.db = new Database(this.filePath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("synchronous = FULL");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS nodes(
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, content TEXT NOT NULL,
        created_at TEXT NOT NULL, metadata_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS edges(
        from_id TEXT NOT NULL, to_id TEXT NOT NULL, kind TEXT NOT NULL,
        weight REAL NOT NULL, created_at TEXT NOT NULL,
        PRIMARY KEY(from_id,to_id,kind)
      );
      CREATE INDEX IF NOT EXISTS edges_from ON edges(from_id);
      CREATE INDEX IF NOT EXISTS nodes_kind ON nodes(kind);
    `);
    return this;
  }
  write(nodes, edges, { nodeBatchSize = 500, edgeBatchSize = 1000 } = {}) {
    if (!this.db) throw new Error("SQLite graph is not open");
    for (const [name, size] of [["nodeBatchSize", nodeBatchSize], ["edgeBatchSize", edgeBatchSize]]) {
      if (!Number.isInteger(size) || size < 1 || size > 5000) throw new Error(name + " must be between 1 and 5000");
    }
    const insertNode = this.db.prepare(`INSERT INTO nodes(id,kind,content,created_at,metadata_json)
      VALUES(@id,@kind,@content,@createdAt,@metadataJson)`);
    const insertEdge = this.db.prepare(`INSERT INTO edges(from_id,to_id,kind,weight,created_at)
      VALUES(@from,@to,@kind,@weight,@createdAt)`);
    const nodeRows = nodes.map(n => ({
      id: n.id, kind: n.kind, content: n.content,
      createdAt: n.createdAt ?? new Date().toISOString(),
      metadataJson: JSON.stringify(cloneJson(n.metadata ?? {}))
    }));
    const edgeRows = edges.map(e => ({
      from: e.from, to: e.to, kind: e.kind, weight: e.weight ?? 1,
      createdAt: e.createdAt ?? new Date().toISOString()
    }));
    let nodeTransactions = 0, edgeTransactions = 0;
    for (const batch of chunks(nodeRows, nodeBatchSize)) {
      this.db.transaction(rows => { for (const row of rows) insertNode.run(row); })(batch);
      nodeTransactions += 1;
    }
    for (const batch of chunks(edgeRows, edgeBatchSize)) {
      this.db.transaction(rows => { for (const row of rows) insertEdge.run(row); })(batch);
      edgeTransactions += 1;
    }
    return {
      nodesWritten: nodeRows.length, edgesWritten: edgeRows.length,
      nodeBatchSize, edgeBatchSize, nodeTransactions, edgeTransactions,
      totalTransactions: nodeTransactions + edgeTransactions
    };
  }
  getNode(id) {
    if (!this.db) throw new Error("SQLite graph is not open");
    const row = this.db.prepare("SELECT id,kind,content,created_at,metadata_json FROM nodes WHERE id=?").get(id);
    return row ? {
      id: row.id, kind: row.kind, content: row.content,
      createdAt: row.created_at, metadata: JSON.parse(row.metadata_json)
    } : null;
  }
  traverse(startId, maxDepth = 3, limit = 1000) {
    if (!this.db) throw new Error("SQLite graph is not open");
    if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > 6) throw new Error("maxDepth must be between 1 and 6");
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new Error("limit must be between 1 and 10000");
    return this.db.prepare(`WITH RECURSIVE reach(id,depth) AS (
      SELECT to_id,1 FROM edges WHERE from_id=?
      UNION ALL
      SELECT e.to_id, r.depth+1 FROM reach r JOIN edges e ON e.from_id=r.id WHERE r.depth<?
    ) SELECT DISTINCT id FROM reach ORDER BY id LIMIT ?`).all(startId, maxDepth, limit).map(row => row.id);
  }
  counts() {
    if (!this.db) throw new Error("SQLite graph is not open");
    return { nodes: this.db.prepare("SELECT count(*) AS n FROM nodes").get().n, relationships: this.db.prepare("SELECT count(*) AS n FROM edges").get().n };
  }
  close() { this.db?.close(); this.db = null; }
}
