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
  #session = null;
  #closed = false;

  static async connect({ uri = process.env.NEO4J_URI ?? "bolt://localhost:7687", user = process.env.NEO4J_USER ?? "neo4j", password = process.env.NEO4J_PASSWORD, database = "neo4j" } = {}) {
    if (!password) throw new Error("NEO4J_PASSWORD is required");
    const graph = new Neo4jKnowledgeGraph(neo4j.driver(uri, neo4j.auth.basic(user, password)), database);
    try {
      await graph.#driver.verifyConnectivity();
      await graph.initialize();
      return graph;
    } catch (error) {
      await graph.close();
      throw error;
    }
  }

  constructor(driver, database) { this.#driver = driver; this.#database = database; }

  #getSession() {
    this.#assertOpen();
    if (!this.#session) this.#session = this.#driver.session({ database: this.#database });
    return this.#session;
  }

  async initialize() {
    const session = this.#getSession();
    await session.run("CREATE CONSTRAINT knowledge_id IF NOT EXISTS FOR (n:Knowledge) REQUIRE n.id IS UNIQUE");
    await session.run("CREATE CONSTRAINT graph_id IF NOT EXISTS FOR (g:Graph) REQUIRE g.id IS UNIQUE");
    await session.run("CREATE INDEX knowledge_kind IF NOT EXISTS FOR (n:Knowledge) ON (n.kind)");
  }

  async addNodes(nodes, { batchSize = 500 } = {}) {
    this.#assertOpen();
    if (!Array.isArray(nodes) || nodes.length === 0) throw new Error("nodes must be a non-empty array");
    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 5000) throw new Error("batchSize must be between 1 and 5000");
    const rows = nodes.map(validateNode);
    const ids = new Set(rows.map(row => row.id));
    if (ids.size !== rows.length) throw new Error("duplicate node IDs in batch");
    const session = this.#getSession();
    let transactions = 0;
    for (let i = 0; i < rows.length; i += batchSize) {
      const batch = rows.slice(i, i + batchSize);
      await session.executeWrite(async tx => {
        await tx.run("UNWIND $rows AS row MERGE (n:Knowledge {id: row.id}) SET n.kind=row.kind, n.content=row.content, n.createdAt=row.createdAt, n.metadataJson=row.metadataJson",{rows:batch});
        await tx.run(`UNWIND $ids AS id MATCH (g:Graph)-[:CONTAINS]->(:Knowledge {id:id})
          MATCH (ancestor:Graph)-[:CONTAINS*0..]->(g)
          WITH DISTINCT ancestor SET ancestor.revision=coalesce(ancestor.revision,0)+1`,
          {ids:batch.map(row=>row.id)});
      });
      transactions += 1;
    }
    return { recordsWritten: rows.length, batchSize, transactions };
  }

  async addEdges(edges, { batchSize = 1000 } = {}) {
    this.#assertOpen();
    if (!Array.isArray(edges) || edges.length === 0) throw new Error("edges must be a non-empty array");
    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 5000) throw new Error("batchSize must be between 1 and 5000");
    const rows = edges.map(validateEdge);
    const session = this.#getSession();
    let transactions = 0;
    for (let i = 0; i < rows.length; i += batchSize) {
      const batch = rows.slice(i, i + batchSize);
      await session.executeWrite(async tx => {
        await tx.run("UNWIND $rows AS row MATCH (a:Knowledge {id: row.from}) MATCH (b:Knowledge {id: row.to}) MERGE (a)-[r:RELATED_TO {kind: row.kind}]->(b) SET r.weight=row.weight, r.createdAt=row.createdAt",{rows:batch});
        await tx.run(`UNWIND $pairs AS pair
          MATCH (g:Graph)-[:CONTAINS]->(a:Knowledge {id:pair.from})
          MATCH (g)-[:CONTAINS]->(b:Knowledge)
          MATCH (a)-[r:RELATED_TO {kind:pair.kind}]->(b)
          MATCH (ancestor:Graph)-[:CONTAINS*0..]->(g)
          WITH DISTINCT ancestor SET ancestor.revision=coalesce(ancestor.revision,0)+1`,
          {pairs:batch.map(row=>({from:row.from,to:row.to,kind:row.kind}))});
      });
      transactions += 1;
    }
    return { recordsWritten: rows.length, batchSize, transactions };
  }

  async createGraph({ id, name, level = 0 }) {
    this.#assertOpen();
    if (typeof id !== "string" || !id.trim() || typeof name !== "string" || !name.trim()) throw new Error("graph id and name are required");
    if (!Number.isInteger(level) || level < 0) throw new Error("graph level must be a non-negative integer");
    const result = await this.#getSession().executeWrite(tx => tx.run(
      "MERGE (g:Graph {id:$id}) SET g.name=$name, g.level=$level, g.revision=coalesce(g.revision,0) RETURN g.id AS id, g.name AS name, g.level AS level, g.revision AS revision",
      { id, name, level }
    ));
    return result.records[0].toObject();
  }

  async attachToGraph(graphId, { nodeId, childGraphId } = {}) {
    this.#assertOpen();
    if ((nodeId && childGraphId) || (!nodeId && !childGraphId)) throw new Error("provide exactly one of nodeId or childGraphId");
    const query = nodeId
      ? "MATCH (g:Graph {id:$graphId}), (n:Knowledge {id:$targetId}) MERGE (g)-[r:CONTAINS]->(n) ON CREATE SET g.revision=coalesce(g.revision,0)+1, r._revisionCreated=true WITH g,r,coalesce(r._revisionCreated,false) AS created SET r._revisionCreated=false RETURN count(*) AS attached,max(CASE WHEN created THEN 1 ELSE 0 END) AS created"
      : "MATCH (g:Graph {id:$graphId}), (child:Graph {id:$targetId}) MERGE (g)-[r:CONTAINS]->(child) ON CREATE SET g.revision=coalesce(g.revision,0)+1, r._revisionCreated=true WITH g,r,coalesce(r._revisionCreated,false) AS created SET r._revisionCreated=false RETURN count(*) AS attached,max(CASE WHEN created THEN 1 ELSE 0 END) AS created";
    const result = await this.#getSession().executeWrite(async tx => {
      if (childGraphId) {
        const cycle = await tx.run("MATCH (child:Graph {id:$targetId})-[:CONTAINS*0..]->(:Graph {id:$graphId}) RETURN count(*) AS cycles",{graphId,targetId:childGraphId});
        if (cycle.records[0].get("cycles").toNumber() > 0) throw new Error("graph containment cycle rejected");
      }
      const attached = await tx.run(query,{graphId,targetId:nodeId ?? childGraphId});
      if (attached.records[0].get("created").toNumber() === 1) {
        await tx.run(`MATCH (parent:Graph {id:$graphId})
          MATCH (ancestor:Graph)-[:CONTAINS*0..]->(parent)
          WHERE ancestor.id <> $graphId
          WITH DISTINCT ancestor SET ancestor.revision=coalesce(ancestor.revision,0)+1`,{graphId});
      }
      return attached;
    });
    if (result.records[0].get("attached").toNumber() !== 1) throw new Error("graph or target node not found");
  }

  async getGraph(id) {
    this.#assertOpen();
    const result = await this.#getSession().executeRead(tx => tx.run(
      "MATCH (g:Graph {id:$id}) RETURN g.id AS id,g.name AS name,g.level AS level,coalesce(g.revision,0) AS revision",
      { id }
    ));
    if (!result.records.length) return null;
    const row = result.records[0];
    return { id:row.get("id"), name:row.get("name"), level:row.get("level"), revision:row.get("revision").toNumber() };
  }

  async getGraphRevisionVector(graphIds) {
    this.#assertOpen();
    if (!Array.isArray(graphIds) || graphIds.some(id => typeof id !== "string" || !id)) throw new Error("graphIds must be an array of non-empty strings");
    if (!graphIds.length) return [];
    const ids = [...new Set(graphIds)].sort();
    const result = await this.#getSession().executeRead(tx => tx.run(
      "MATCH (g:Graph) WHERE g.id IN $ids RETURN g.id AS id,coalesce(g.revision,0) AS revision ORDER BY id",{ids}
    ));
    if (result.records.length !== ids.length) throw new Error("one or more graph dependencies no longer exist");
    return result.records.map(row=>[row.get("id"),row.get("revision").toNumber()]);
  }

  async getGraphContents(id) {
    this.#assertOpen();
    return this.#getSession().executeRead(async tx => {
      const graphResult = await tx.run("MATCH (g:Graph {id:$id}) RETURN g.id AS id", { id });
      if (!graphResult.records.length) throw new Error("graph not found: " + id);
      const nodesResult = await tx.run(
        "MATCH (:Graph {id:$id})-[:CONTAINS]->(n:Knowledge) RETURN n.id AS id,n.kind AS kind,n.content AS content,n.createdAt AS createdAt,n.metadataJson AS metadataJson ORDER BY id",
        { id }
      );
      const nodeIds = nodesResult.records.map(r => r.get("id"));
      const edgesResult = await tx.run(
        "MATCH (:Graph {id:$id})-[:CONTAINS]->(a:Knowledge)-[r:RELATED_TO]->(b:Knowledge)<-[:CONTAINS]-(:Graph {id:$id}) RETURN a.id AS from,b.id AS to,r.kind AS kind,r.weight AS weight,r.createdAt AS createdAt ORDER BY from,kind,to",
        { id }
      );
      const childrenResult = await tx.run(
        "MATCH (:Graph {id:$id})-[:CONTAINS]->(child:Graph) RETURN child.id AS id,child.name AS name,child.level AS level ORDER BY id",
        { id }
      );
      return {
        nodes: nodesResult.records.map(r => ({ id:r.get("id"),kind:r.get("kind"),content:r.get("content"),createdAt:r.get("createdAt"),metadata:JSON.parse(r.get("metadataJson") ?? "{}") })),
        edges: edgesResult.records.map(r => ({ from:r.get("from"),to:r.get("to"),kind:r.get("kind"),weight:r.get("weight"),createdAt:r.get("createdAt") })),
        childGraphs: childrenResult.records.map(r => ({ id:r.get("id"),name:r.get("name"),level:r.get("level") }))
      };
    });
  }

  async getNode(id) {
    this.#assertOpen();
    const result = await this.#getSession().executeRead(tx => tx.run("MATCH (n:Knowledge {id:$id}) RETURN n", { id }));
    if (!result.records.length) return null;
    const n = result.records[0].get("n").properties;
    return { id: n.id, kind: n.kind, content: n.content, createdAt: n.createdAt, metadata: JSON.parse(n.metadataJson ?? "{}") };
  }

  async traverse(startId, { maxDepth = 3, limit = 1000 } = {}) {
    this.#assertOpen();
    if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > 6) throw new Error("maxDepth must be between 1 and 6");
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new Error("limit must be between 1 and 10000");
    const result = await this.#getSession().executeRead(tx => tx.run(
      "MATCH p=(s:Knowledge {id:$startId})-[:RELATED_TO*1..6]->(n:Knowledge) WHERE length(p) <= $maxDepth RETURN DISTINCT n.id AS id ORDER BY id LIMIT $limit",
      { startId, maxDepth, limit: neo4j.int(limit) }
    ));
    return result.records.map(record => record.get("id"));
  }

  async counts() {
    this.#assertOpen();
    const result = await this.#getSession().executeRead(tx => tx.run(
      "MATCH (n:Knowledge) WITH count(n) AS nodes OPTIONAL MATCH (:Knowledge)-[r:RELATED_TO]->(:Knowledge) RETURN nodes, count(r) AS relationships"
    ));
    return { nodes: result.records[0].get("nodes").toNumber(), relationships: result.records[0].get("relationships").toNumber() };
  }

  async deleteNodes(ids) {
    this.#assertOpen();
    if (!Array.isArray(ids) || ids.some(id => typeof id !== "string" || !id)) throw new Error("ids must be an array of non-empty strings");
    await this.#getSession().executeWrite(async tx => {
      await tx.run(`UNWIND $ids AS id MATCH (g:Graph)-[:CONTAINS]->(:Knowledge {id:id})
        MATCH (ancestor:Graph)-[:CONTAINS*0..]->(g)
        WITH DISTINCT ancestor SET ancestor.revision=coalesce(ancestor.revision,0)+1`,{ids});
      await tx.run("MATCH (n:Knowledge) WHERE n.id IN $ids DETACH DELETE n",{ids});
    });
  }

  async close() {
    if (this.#closed) return;
    this.#closed = true;
    try { await this.#session?.close(); }
    finally { await this.#driver.close(); }
    this.#session = null;
  }

  #assertOpen() { if (this.#closed) throw new Error("knowledge graph is closed"); }
}
