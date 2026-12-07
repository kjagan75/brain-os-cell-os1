import { createHash } from "node:crypto";

const DEFAULT_BOUNDS = Object.freeze({ maxGraphDepth: 3, maxNodes: 500, maxEdges: 1500 });

function validateBounds(bounds) {
  const resolved = { ...DEFAULT_BOUNDS, ...bounds };
  for (const [key, value] of Object.entries(resolved)) {
    if (!Number.isSafeInteger(value) || value < 0 || (key !== "maxGraphDepth" && value < 1)) {
      throw new Error(`${key} must be a valid non-negative integer (and at least 1 for node/edge limits)`);
    }
  }
  return resolved;
}

const compareId = (a, b) => String(a).localeCompare(String(b));
const edgeId = edge => `${edge.from}|${edge.kind}|${edge.to}`;
const clone = value => JSON.parse(JSON.stringify(value));
const revisionFingerprint = vector => createHash("sha256").update(JSON.stringify(vector)).digest("hex");

async function readRevisionVector(store, ids) {
  const ordered = [...ids].sort(compareId);
  if (typeof store.getGraphRevisionVector === "function") {
    return store.getGraphRevisionVector(ordered);
  }
  const vector = [];
  // Keep reads sequential: Neo4j adapter uses a single session.
  for (const id of ordered) {
    const graph = await store.getGraph(id);
    if (!graph) throw new Error(`graph dependency disappeared during summary construction: ${id}`);
    vector.push([id, graph.revision ?? 0]);
  }
  return vector;
}

/**
 * Build a deterministic graph summary using a backend-neutral adapter contract.
 * Each graph revision is captured immediately before its contents are read.
 * A final revision-vector comparison rejects mixed-version snapshots.
 */
export async function buildAbstractionSummary(store, graphId, bounds = {}) {
  if (!store || typeof store.getGraph !== "function" || typeof store.getGraphContents !== "function") {
    throw new Error("store must implement getGraph and getGraphContents");
  }
  if (typeof graphId !== "string" || !graphId.trim()) throw new Error("graphId must be a non-empty string");
  const limits = validateBounds(bounds);
  const root = await store.getGraph(graphId);
  if (!root) throw new Error(`graph not found: ${graphId}`);

  const nodes = new Map();
  const edges = new Map();
  const childGraphs = new Map();
  const graphIds = new Set();
  const revisionsBefore = new Map();
  const visiting = new Set();
  const visited = new Set();
  const truncation = { nodes: 0, edges: 0, graphs: 0 };

  async function visit(currentId, depth) {
    if (visiting.has(currentId)) throw new Error(`cycle detected in graph containment at ${currentId}`);
    if (visited.has(currentId)) return;
    if (depth > limits.maxGraphDepth) {
      truncation.graphs += 1;
      return;
    }
    visiting.add(currentId);
    visited.add(currentId);
    graphIds.add(currentId);

    const graph = currentId === root.id ? root : await store.getGraph(currentId);
    if (!graph) throw new Error(`graph not found: ${currentId}`);
    revisionsBefore.set(currentId, graph.revision ?? 0);

    const contents = await store.getGraphContents(currentId);
    const orderedNodes = [...(contents.nodes ?? [])].sort((a, b) => compareId(a.id, b.id));
    for (const node of orderedNodes) {
      if (!nodes.has(node.id) && nodes.size >= limits.maxNodes) { truncation.nodes += 1; continue; }
      nodes.set(node.id, clone(node));
    }
    const orderedEdges = [...(contents.edges ?? [])].sort((a, b) => compareId(edgeId(a), edgeId(b)));
    for (const edge of orderedEdges) {
      const id = edgeId(edge);
      if (!edges.has(id) && edges.size >= limits.maxEdges) { truncation.edges += 1; continue; }
      edges.set(id, clone(edge));
    }
    const orderedChildren = [...(contents.childGraphs ?? [])].sort((a, b) => compareId(a.id, b.id));
    for (const child of orderedChildren) {
      if (depth >= limits.maxGraphDepth) { truncation.graphs += 1; continue; }
      childGraphs.set(child.id, { id: child.id, name: child.name, level: child.level });
      await visit(child.id, depth + 1);
    }
    visiting.delete(currentId);
  }

  await visit(graphId, 0);
  const orderedGraphIds = [...graphIds].sort(compareId);
  const beforeVector = orderedGraphIds.map(id => [id, revisionsBefore.get(id)]);
  const afterVector = await readRevisionVector(store, orderedGraphIds);
  if (JSON.stringify(beforeVector) !== JSON.stringify(afterVector)) {
    const error = new Error("graph changed during summary construction; refusing an inconsistent snapshot");
    error.code = "GRAPH_CHANGED_DURING_SUMMARY";
    throw error;
  }

  const truncated = truncation.nodes + truncation.edges + truncation.graphs > 0;
  const graphRevision = revisionFingerprint(beforeVector);

  return {
    schemaVersion: 1,
    graphId: root.id,
    graphRevision,
    bounds: limits,
    nodes: [...nodes.values()].sort((a, b) => compareId(a.id, b.id)),
    edges: [...edges.values()].sort((a, b) => compareId(edgeId(a), edgeId(b))),
    childGraphs: [...childGraphs.values()].sort((a, b) => compareId(a.id, b.id)),
    dependencies: {
      nodeIds: [...nodes.keys()].sort(compareId),
      edgeIds: [...edges.keys()].sort(compareId),
      graphIds: orderedGraphIds
    },
    truncated,
    truncation
  };
}
