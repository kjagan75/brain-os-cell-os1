import neo4j from "neo4j-driver";

const cloneJson = value => JSON.parse(JSON.stringify(value));
function validateNode(node) {
  if (!node || typeof node.id !== "string" || !node.id.trim()) throw new Error("node.id must be a non-empty string");
  if (typeof node.kind !== "string" || !node.kind.trim()) throw new Error("node.kind must be a non-empty string");
  if (typeof node.content !== "string" || !node.content.trim()) throw new Error("node.content must be a non-empty string");
  const metadata = node.metadata ?? {};
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("node.metadata must be an object");
  return { id: node.id, kind: node.kind, content: node.content, createdAt: node.createdAt ?? new Date().toISOString(), metadataJson: JSON.stringify(cloneJson(metadata)) };
}
function validateEdge(edge) {
  if (!edge || typeof edge.from !== "string" || !edge.from || typeof edge.to !== "string" || !edge.to) throw new Error("edge.from and edge.to are required");
  if (typeof edge.kind !== "string" || !edge.kind.trim()) throw new Error("edge.kind must be a non-empty string");
  const weight = edge.weight ?? 1;
  if (typeof weight !== "number" || !Number.isFinite(weight)) throw new Error("edge.weight must be finite");
  return { from: edge.from, to: edge.to, kind: edge.kind, weight, createdAt: edge.createdAt ?? new Date().toISOString() };
}

export class Neo4jKnowledgeGraph {
  #driver;
  #database;
  #closed = false;

  static async connect({ uri = process.env.NEO4J_URI ?? "bolt://localhost:7687", user = process.env.NEO4J_USER ?? "neo4j", password = process.env.NEO4J_PASSWORD, database = "neo4j" } = {}) {
    if (!password) throw new Error("NEO4J_PASSWORD is required");
    const graph = new Neo4jKnowledgeGraph(neo4j.driver(uri, neo4j.auth.basic(user, password)), database);
    try {
      await graph.#driver.verifyConnectivity();
      await graph.initialize();
      return graph;
    } catch (error) {
      await graph.#driver.close();
      throw error;
    }
  }

  constructor(driver, database) { this.#driver = driver; this.#database = database; }

  async initialize() {
    this.#assertOpen();
    const session = this.#driver.session({ database: this.#database });
    try {
      await session.run("CREATE CONSTRAINT knowledge_id IF NOT EXISTS FOR (n:Knowledge) REQUIRE n.id IS UNIQUE");
      await session.run("CREATE CONSTRAINT graph_id IF NOT EXISTS FOR (g:Graph) REQUIRE g.id IS UNIQUE");
      await session.run("CREATE INDEX knowledge_kind IF NOT EXISTS FOR (n:Knowledge) ON (n.kind)");
    } finally { await session.close(); }
  }

  async addNodes(nodes, { batchSize = 500 } = {}) {
    this.#assertOpen();
    if (!Array.isArray(nodes) || nodes.length === 0) throw new Error("nodes must be a non-empty array");
    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 5000) throw new Error("batchSize must be between 1 and 5000");
    const rows = nodes.map(validateNode);
    const ids = new Set(rows.map(row => row.id));
    if (ids.size !== rows.length) throw new Error("duplicate node IDs in batch");
    const session = this.#driver.session({ database: this.#database });
    try {
      for (let i = 0; i < rows.length; i += batchSize) {
        const batch = rows.slice(i, i + batchSize);
        await session.executeWrite(tx => tx.run(
          "UNWIND $rows AS row MERGE (n:Knowledge {id: row.id}) SET n.kind=row.kind, n.content=row.content, n.createdAt=row.createdAt, n.metadataJson=row.metadataJson",
          { rows: batch }
        ));
      }
    } finally { await session.close(); }
    return rows.length;
  }

  async addEdges(edges, { batchSize = 1000 } = {}) {
    this.#assertOpen();
    if (!Array.isArray(edges) || edges.length === 0) throw new Error("edges must be a non-empty array");
    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 5000) throw new Error("batchSize must be between 1 and 5000");
    const rows = edges.map(validateEdge);
    const session = this.#driver.session({ database: this.#database });
    try {
      for (let i = 0; i < rows.length; i += batchSize) {
        const batch = rows.slice(i, i + batchSize);
        await session.executeWrite(tx => tx.run(
          "UNWIND $rows AS row MATCH (a:Knowledge {id: row.from}) MATCH (b:Knowledge {id: row.to}) MERGE (a)-[r:RELATED_TO {kind: row.kind}]->(b) SET r.weight=row.weight, r.createdAt=row.createdAt",
          { rows: batch }
        ));
      }
    } finally { await session.close(); }
    return rows.length;
  }

  async createGraph({ id, name, level = 0 }) {
    this.#assertOpen();
    if (typeof id !== "string" || !id.trim() || typeof name !== "string" || !name.trim()) throw new Error("graph id and name are required");
    if (!Number.isInteger(level) || level < 0) throw new Error("graph level must be a non-negative integer");
    const session = this.#driver.session({ database: this.#database });
    try {
      const result = await session.executeWrite(tx => tx.run(
        "MERGE (g:Graph {id:$id}) SET g.name=$name, g.level=$level, g.revision=coalesce(g.revision,0) RETURN g.id AS id, g.name AS name, g.level AS level, g.revision AS revision",
        { id, name, level }
      ));
      return result.records[0].toObject();
    } finally { await session.close(); }
  }

  async attachToGraph(graphId, { nodeId, childGraphId } = {}) {
    this.#assertOpen();
    if ((nodeId && childGraphId) || (!nodeId && !childGraphId)) throw new Error("provide exactly one of nodeId or childGraphId");
    const session = this.#driver.session({ database: this.#database });
    try {
      const query = nodeId
        ? "MATCH (g:Graph {id:$graphId}), (n:Knowledge {id:$targetId}) MERGE (g)-[:CONTAINS]->(n) RETURN count(*) AS attached"
        : "MATCH (g:Graph {id:$graphId}), (child:Graph {id:$targetId}) MERGE (g)-[:CONTAINS]->(child) RETURN count(*) AS attached";
      const result = await session.executeWrite(tx => tx.run(query, { graphId, targetId: nodeId ?? childGraphId }));
      if (result.records[0].get("attached").toNumber() !== 1) throw new Error("graph or target node not found");
    } finally { await session.close(); }
  }

  async getNode(id) {
    this.#assertOpen();
    const session = this.#driver.session({ database: this.#database });
    try {
      const result = await session.executeRead(tx => tx.run("MATCH (n:Knowledge {id:$id}) RETURN n", { id }));
      if (!result.records.length) return null;
      const n = result.records[0].get("n").properties;
      return { id: n.id, kind: n.kind, content: n.content, createdAt: n.createdAt, metadata: JSON.parse(n.metadataJson ?? "{}") };
    } finally { await session.close(); }
  }

  async traverse(startId, { maxDepth = 3, limit = 1000 } = {}) {
    this.#assertOpen();
    if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > 3) throw new Error("maxDepth must be between 1 and 3");
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new Error("limit must be between 1 and 10000");
    const session = this.#driver.session({ database: this.#database });
    try {
      const result = await session.executeRead(tx => tx.run(
        "MATCH p=(s:Knowledge {id:$startId})-[:RELATED_TO*1..3]->(n:Knowledge) WHERE length(p) <= $maxDepth RETURN DISTINCT n.id AS id ORDER BY id LIMIT $limit",
        { startId, maxDepth, limit: neo4j.int(limit) }
      ));
      return result.records.map(record => record.get("id"));
    } finally { await session.close(); }
  }

  async counts() {
    this.#assertOpen();
    const session = this.#driver.session({ database: this.#database });
    try {
      const result = await session.executeRead(tx => tx.run(
        "MATCH (n:Knowledge) WITH count(n) AS nodes OPTIONAL MATCH (:Knowledge)-[r:RELATED_TO]->(:Knowledge) RETURN nodes, count(r) AS relationships"
      ));
      return { nodes: result.records[0].get("nodes").toNumber(), relationships: result.records[0].get("relationships").toNumber() };
    } finally { await session.close(); }
  }

  async deleteNodes(ids) {
    this.#assertOpen();
    if (!Array.isArray(ids) || ids.some(id => typeof id !== "string" || !id)) throw new Error("ids must be an array of non-empty strings");
    const session = this.#driver.session({ database: this.#database });
    try { await session.executeWrite(tx => tx.run("MATCH (n:Knowledge) WHERE n.id IN $ids DETACH DELETE n", { ids })); }
    finally { await session.close(); }
  }

  async close() { if (!this.#closed) { this.#closed = true; await this.#driver.close(); } }
  #assertOpen() { if (this.#closed) throw new Error("knowledge graph is closed"); }
}
