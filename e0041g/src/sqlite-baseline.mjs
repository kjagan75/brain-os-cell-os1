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
    this.db.pragma("foreign_keys = ON");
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

      -- Revision triggers make graph summaries mutation-aware. A change in a nested
      -- graph advances that graph and every containing ancestor in the same commit.
      CREATE TRIGGER IF NOT EXISTS graph_nodes_insert_revision AFTER INSERT ON graph_nodes BEGIN
        UPDATE graphs SET revision=revision+1 WHERE id IN (
          WITH RECURSIVE ancestors(id) AS (
            SELECT NEW.graph_id UNION
            SELECT c.parent_graph_id FROM graph_children c JOIN ancestors a ON c.child_graph_id=a.id
          ) SELECT id FROM ancestors
        );
      END;
      CREATE TRIGGER IF NOT EXISTS graph_nodes_delete_revision AFTER DELETE ON graph_nodes BEGIN
        UPDATE graphs SET revision=revision+1 WHERE id IN (
          WITH RECURSIVE ancestors(id) AS (
            SELECT OLD.graph_id UNION
            SELECT c.parent_graph_id FROM graph_children c JOIN ancestors a ON c.child_graph_id=a.id
          ) SELECT id FROM ancestors
        );
      END;
      CREATE TRIGGER IF NOT EXISTS graph_children_insert_revision AFTER INSERT ON graph_children BEGIN
        UPDATE graphs SET revision=revision+1 WHERE id IN (
          WITH RECURSIVE ancestors(id) AS (
            SELECT NEW.parent_graph_id UNION
            SELECT c.parent_graph_id FROM graph_children c JOIN ancestors a ON c.child_graph_id=a.id
          ) SELECT id FROM ancestors
        );
      END;
      CREATE TRIGGER IF NOT EXISTS graph_children_delete_revision AFTER DELETE ON graph_children BEGIN
        UPDATE graphs SET revision=revision+1 WHERE id IN (
          WITH RECURSIVE ancestors(id) AS (
            SELECT OLD.parent_graph_id UNION
            SELECT c.parent_graph_id FROM graph_children c JOIN ancestors a ON c.child_graph_id=a.id
          ) SELECT id FROM ancestors
        );
      END;
      CREATE TRIGGER IF NOT EXISTS nodes_update_revision AFTER UPDATE OF kind,content,metadata_json ON nodes BEGIN
        UPDATE graphs SET revision=revision+1 WHERE id IN (
          WITH RECURSIVE ancestors(id) AS (
            SELECT graph_id FROM graph_nodes WHERE node_id=NEW.id UNION
            SELECT c.parent_graph_id FROM graph_children c JOIN ancestors a ON c.child_graph_id=a.id
          ) SELECT id FROM ancestors
        );
      END;
      CREATE TRIGGER IF NOT EXISTS edges_insert_revision AFTER INSERT ON edges BEGIN
        UPDATE graphs SET revision=revision+1 WHERE id IN (
          WITH RECURSIVE ancestors(id) AS (
            SELECT a.graph_id FROM graph_nodes a JOIN graph_nodes b ON b.graph_id=a.graph_id
              WHERE a.node_id=NEW.from_id AND b.node_id=NEW.to_id UNION
            SELECT c.parent_graph_id FROM graph_children c JOIN ancestors a ON c.child_graph_id=a.id
          ) SELECT id FROM ancestors
        );
      END;
      CREATE TRIGGER IF NOT EXISTS edges_update_revision AFTER UPDATE OF from_id,to_id,kind,weight ON edges BEGIN
        UPDATE graphs SET revision=revision+1 WHERE id IN (
          WITH RECURSIVE ancestors(id) AS (
            SELECT a.graph_id FROM graph_nodes a JOIN graph_nodes b ON b.graph_id=a.graph_id
              WHERE a.node_id=NEW.from_id AND b.node_id=NEW.to_id UNION
            SELECT c.parent_graph_id FROM graph_children c JOIN ancestors a ON c.child_graph_id=a.id
          ) SELECT id FROM ancestors
        );
      END;
      CREATE TRIGGER IF NOT EXISTS edges_delete_revision AFTER DELETE ON edges BEGIN
        UPDATE graphs SET revision=revision+1 WHERE id IN (
          WITH RECURSIVE ancestors(id) AS (
            SELECT a.graph_id FROM graph_nodes a JOIN graph_nodes b ON b.graph_id=a.graph_id
              WHERE a.node_id=OLD.from_id AND b.node_id=OLD.to_id UNION
            SELECT c.parent_graph_id FROM graph_children c JOIN ancestors a ON c.child_graph_id=a.id
          ) SELECT id FROM ancestors
        );
      END;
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
      this.db.transaction(rows => {
        for (const row of rows) {
          if (!this.db.prepare("SELECT 1 FROM nodes WHERE id=?").get(row.from) ||
              !this.db.prepare("SELECT 1 FROM nodes WHERE id=?").get(row.to)) throw new Error("edge endpoint not found");
          insertEdge.run(row);
        }
      })(batch);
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
  updateGraph({ id, name, level }) {
    if (!this.db) throw new Error("SQLite graph is not open");
    if (typeof id !== "string" || !id.trim() || typeof name !== "string" || !name.trim()) throw new Error("graph id and name are required");
    if (!Number.isInteger(level) || level < 0) throw new Error("graph level must be a non-negative integer");
    return this.db.transaction(() => {
      const current = this.getGraph(id);
      if (!current) return false;
      if (current.name === name && current.level === level) return true;
      this.db.prepare("UPDATE graphs SET name=?,level=?,revision=revision+1 WHERE id=?").run(name,level,id);
      this.db.prepare(`WITH RECURSIVE ancestors(id) AS (
        SELECT parent_graph_id FROM graph_children WHERE child_graph_id=?
        UNION SELECT c.parent_graph_id FROM graph_children c JOIN ancestors a ON c.child_graph_id=a.id
      ) UPDATE graphs SET revision=revision+1 WHERE id IN (SELECT id FROM ancestors)`).run(id);
      return true;
    })();
  }
  attachNodeToGraph(graphId, nodeId) {
    if (!this.db) throw new Error("SQLite graph is not open");
    return this.db.transaction(() => {
      const result = this.db.prepare("INSERT OR IGNORE INTO graph_nodes(graph_id,node_id) VALUES(?,?)").run(graphId,nodeId);
      if (!this.db.prepare("SELECT 1 FROM graphs WHERE id=?").get(graphId) || !this.db.prepare("SELECT 1 FROM nodes WHERE id=?").get(nodeId)) throw new Error("graph or target node not found");
      return result.changes === 1;
    })();
  }
  attachChildGraph(parentId, childId) {
    if (!this.db) throw new Error("SQLite graph is not open");
    return this.db.transaction(() => {
      const result = this.db.prepare("INSERT OR IGNORE INTO graph_children(parent_graph_id,child_graph_id) VALUES(?,?)").run(parentId,childId);
      if (!this.db.prepare("SELECT 1 FROM graphs WHERE id=?").get(parentId) || !this.db.prepare("SELECT 1 FROM graphs WHERE id=?").get(childId)) throw new Error("parent or child graph not found");
      if (result.changes) {
        const cycle = this.db.prepare(`WITH RECURSIVE descendants(id) AS (
          SELECT child_graph_id FROM graph_children WHERE parent_graph_id=?
          UNION SELECT c.child_graph_id FROM graph_children c JOIN descendants d ON c.parent_graph_id=d.id
        ) SELECT 1 FROM descendants WHERE id=? LIMIT 1`).get(childId,parentId);
        if (cycle) throw new Error("graph containment cycle rejected");
      }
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
  updateNode({ id, kind, content, metadata = {} }) {
    if (!this.db) throw new Error("SQLite graph is not open");
    if (typeof id !== "string" || !id || typeof kind !== "string" || !kind.trim() ||
        typeof content !== "string" || !content.trim() || !metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
      throw new Error("valid node id, kind, content and metadata are required");
    }
    const metadataJson = JSON.stringify(cloneJson(metadata));
    const current = this.db.prepare("SELECT kind,content,metadata_json FROM nodes WHERE id=?").get(id);
    if (!current) return false;
    if (current.kind === kind && current.content === content && current.metadata_json === metadataJson) return true;
    const result = this.db.prepare("UPDATE nodes SET kind=?,content=?,metadata_json=? WHERE id=?")
      .run(kind,content,metadataJson,id);
    return result.changes === 1;
  }
  addEdge(edge) {
    if (!this.db) throw new Error("SQLite graph is not open");
    if (!edge || typeof edge.from !== "string" || !edge.from || typeof edge.to !== "string" || !edge.to ||
        typeof edge.kind !== "string" || !edge.kind.trim()) throw new Error("valid edge endpoints and kind are required");
    const weight = edge.weight ?? 1;
    if (typeof weight !== "number" || !Number.isFinite(weight)) throw new Error("edge.weight must be finite");
    return this.db.transaction(() => {
      if (!this.db.prepare("SELECT 1 FROM nodes WHERE id=?").get(edge.from) ||
          !this.db.prepare("SELECT 1 FROM nodes WHERE id=?").get(edge.to)) throw new Error("edge endpoint not found");
      this.db.prepare("INSERT INTO edges(from_id,to_id,kind,weight,created_at) VALUES(?,?,?,?,?)")
        .run(edge.from,edge.to,edge.kind,weight,edge.createdAt ?? new Date().toISOString());
      return true;
    })();
  }
  updateEdge({ from, to, kind, weight }) {
    if (!this.db) throw new Error("SQLite graph is not open");
    if (typeof weight !== "number" || !Number.isFinite(weight)) throw new Error("edge.weight must be finite");
    const current = this.db.prepare("SELECT weight FROM edges WHERE from_id=? AND to_id=? AND kind=?").get(from,to,kind);
    if (!current) return false;
    if (current.weight === weight) return true;
    return this.db.prepare("UPDATE edges SET weight=? WHERE from_id=? AND to_id=? AND kind=?").run(weight,from,to,kind).changes === 1;
  }
  deleteEdge({ from, to, kind }) {
    if (!this.db) throw new Error("SQLite graph is not open");
    return this.db.prepare("DELETE FROM edges WHERE from_id=? AND to_id=? AND kind=?").run(from,to,kind).changes === 1;
  }
  deleteNodes(ids) {
    if (!this.db) throw new Error("SQLite graph is not open");
    if (!Array.isArray(ids) || ids.some(id => typeof id !== "string" || !id)) throw new Error("ids must be an array of non-empty strings");
    return this.db.transaction(() => {
      const remove = this.db.prepare("DELETE FROM nodes WHERE id=?");
      let deleted = 0;
      for (const id of ids) {
        this.db.prepare("DELETE FROM edges WHERE from_id=? OR to_id=?").run(id,id);
        deleted += remove.run(id).changes;
      }
      return deleted;
    })();
  }
  detachNodeFromGraph(graphId,nodeId) {
    if (!this.db) throw new Error("SQLite graph is not open");
    return this.db.prepare("DELETE FROM graph_nodes WHERE graph_id=? AND node_id=?").run(graphId,nodeId).changes === 1;
  }
  detachChildGraph(parentId,childId) {
    if (!this.db) throw new Error("SQLite graph is not open");
    return this.db.prepare("DELETE FROM graph_children WHERE parent_graph_id=? AND child_graph_id=?").run(parentId,childId).changes === 1;
  }
  getGraphRevisionVector(graphIds) {
    if (!this.db) throw new Error("SQLite graph is not open");
    if (!Array.isArray(graphIds) || graphIds.some(id => typeof id !== "string" || !id)) throw new Error("graphIds must be an array of non-empty strings");
    if (!graphIds.length) return [];
    const ids = [...new Set(graphIds)].sort();
    const rows = this.db.prepare(`SELECT id,revision FROM graphs WHERE id IN (${ids.map(() => "?").join(",")}) ORDER BY id`).all(...ids);
    if (rows.length !== new Set(graphIds).size) throw new Error("one or more graph dependencies no longer exist");
    return rows.map(row => [row.id,row.revision]);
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
