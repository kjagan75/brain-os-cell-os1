const EDGE_KINDS = ["RELATED_TO", "SUPPORTS", "DERIVED_FROM"];

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeGraphDataset({ size, density = "sparse", seed = 41001, prefix = "n" } = {}) {
  if (!Number.isInteger(size) || size < 10) throw new Error("size must be an integer >= 10");
  if (!["sparse", "dense"].includes(density)) throw new Error("density must be sparse or dense");
  if (!Number.isInteger(seed) || seed < 0) throw new Error("seed must be a non-negative integer");

  const degree = density === "sparse" ? 3 : 6;
  if (degree >= size) throw new Error("size must exceed the configured out-degree");
  const random = seededRandom(seed);
  const nodes = Array.from({ length: size }, (_, i) => ({
    id: prefix + i,
    kind: i % 5 === 0 ? "Observation" : "Concept",
    content: "synthetic knowledge node " + i,
    createdAt: "2026-01-01T00:00:00.000Z",
    metadata: { ordinal: i, seed }
  }));
  const edges = [];
  const edgeTypeCounts = Object.fromEntries(EDGE_KINDS.map(kind => [kind, 0]));
  const outDegrees = new Array(size).fill(0);

  for (let source = 0; source < size; source += 1) {
    const targets = new Set();
    while (targets.size < degree) {
      let target = Math.floor(random() * size);
      if (target === source) target = (target + 1) % size;
      targets.add(target);
    }
    for (const target of targets) {
      const kind = EDGE_KINDS[edges.length % EDGE_KINDS.length];
      edges.push({
        from: prefix + source,
        to: prefix + target,
        kind,
        weight: 1,
        createdAt: "2026-01-02T00:00:00.000Z"
      });
      edgeTypeCounts[kind] += 1;
      outDegrees[source] += 1;
    }
  }

  return {
    nodes,
    edges,
    metadata: {
      density,
      seed,
      nodeCount: nodes.length,
      relationshipCount: edges.length,
      configuredOutDegree: degree,
      degreeDistribution: {
        min: Math.min(...outDegrees),
        max: Math.max(...outDegrees),
        mean: outDegrees.reduce((sum, value) => sum + value, 0) / outDegrees.length
      },
      edgeTypeCounts
    }
  };
}
