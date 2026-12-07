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
      CREATE TABLE IF NOT EXISTS graphs(
        id TEXT PRIMARY KEY, name TEXT NOT NULL, level INTEGER NOT NULL,
        revision INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS graph_nodes(
        graph_id TEXT NOT NULL REFERENCES graphs(id) ON DELETE CASCADE,
        node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
        PRIMARY KEY(graph_id,node_id)
      );
      CREATE INDEX IF NOT EXISTS graph_nodes_node ON graph_nodes(node_id);
      CREATE TABLE IF NOT EXISTS graph_children(
        parent_graph_id TEXT NOT NULL REFERENCES graphs(id) ON DELETE CASCADE,
        child_graph_id TEXT NOT NULL REFERENCES graphs(id) ON DELETE CASCADE,
        PRIMARY KEY(parent_graph_id,child_graph_id),
        CHECK(parent_graph_id <> child_graph_id)
      );
      CREATE INDEX IF NOT EXISTS graph_children_child ON graph_children(child_graph_id);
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
  createGraph({ id, name, level = 0 }) {
    if (!this.db) throw new Error("SQLite graph is not open");
    if (typeof id !== "string" || !id.trim() || typeof name !== "string" || !name.trim()) throw new Error("graph id and name are required");
    if (!Number.isInteger(level) || level < 0) throw new Error("graph level must be a non-negative integer");
    this.db.prepare("INSERT INTO graphs(id,name,level,revision) VALUES(?,?,?,0)").run(id,name,level);
    return this.getGraph(id);
  }
  attachNodeToGraph(graphId, nodeId) {
    if (!this.db) throw new Error("SQLite graph is not open");
    return this.db.transaction(() => {
      const result = this.db.prepare("INSERT OR IGNORE INTO graph_nodes(graph_id,node_id) VALUES(?,?)").run(graphId,nodeId);
      if (result.changes) this.db.prepare("UPDATE graphs SET revision=revision+1 WHERE id=?").run(graphId);
      if (!this.db.prepare("SELECT 1 FROM graphs WHERE id=?").get(graphId) || !this.db.prepare("SELECT 1 FROM nodes WHERE id=?").get(nodeId)) throw new Error("graph or target node not found");
      return result.changes === 1;
    })();
  }
  attachChildGraph(parentId, childId) {
    if (!this.db) throw new Error("SQLite graph is not open");
    return this.db.transaction(() => {
      const result = this.db.prepare("INSERT OR IGNORE INTO graph_children(parent_graph_id,child_graph_id) VALUES(?,?)").run(parentId,childId);
      if (!this.db.prepare("SELECT 1 FROM graphs WHERE id=?").get(parentId) || !this.db.prepare("SELECT 1 FROM graphs WHERE id=?").get(childId)) throw new Error("parent or child graph not found");
      if (result.changes) this.db.prepare("UPDATE graphs SET revision=revision+1 WHERE id=?").run(parentId);
      return result.changes === 1;
    })();
  }
  getGraph(id) {
    if (!this.db) throw new Error("SQLite graph is not open");
    const row = this.db.prepare("SELECT id,name,level,revision FROM graphs WHERE id=?").get(id);
    return row ?? null;
  }
  getGraphContents(id) {
    if (!this.db) throw new Error("SQLite graph is not open");
    return this.db.transaction(() => {
      if (!this.db.prepare("SELECT 1 FROM graphs WHERE id=?").get(id)) throw new Error("graph not found: " + id);
      const nodes = this.db.prepare(`SELECT n.id,n.kind,n.content,n.created_at AS createdAt,n.metadata_json AS metadataJson
        FROM graph_nodes gn JOIN nodes n ON n.id=gn.node_id WHERE gn.graph_id=? ORDER BY n.id`).all(id)
        .map(n => ({ id:n.id,kind:n.kind,content:n.content,createdAt:n.createdAt,metadata:JSON.parse(n.metadataJson) }));
      const edges = this.db.prepare(`SELECT e.from_id AS "from",e.to_id AS "to",e.kind,e.weight,e.created_at AS createdAt
        FROM edges e JOIN graph_nodes a ON a.node_id=e.from_id AND a.graph_id=?
        JOIN graph_nodes b ON b.node_id=e.to_id AND b.graph_id=? ORDER BY e.from_id,e.kind,e.to_id`).all(id,id);
      const childGraphs = this.db.prepare(`SELECT g.id,g.name,g.level FROM graph_children c
        JOIN graphs g ON g.id=c.child_graph_id WHERE c.parent_graph_id=? ORDER BY g.id`).all(id);
      return { nodes, edges, childGraphs };
    })();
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
