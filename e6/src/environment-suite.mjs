import { generateWorld } from "../../e5/src/world-generator.mjs";

function hash(seed, value) {
  let x = (seed ^ value) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}
function shuffle(values, seed) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = hash(seed, i) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function cloneWorld(world) {
  return {
    snapshot: {
      observationId: world.snapshot.observationId,
      entities: world.snapshot.entities.map(entity => ({ id: entity.id, features: { ...entity.features } })),
      relations: world.snapshot.relations.map(edge => ({ ...edge }))
    },
    evaluatorTruth: {
      latentById: { ...world.evaluatorTruth.latentById },
      relationKinds: world.evaluatorTruth.relationKinds.map(item => ({ ...item }))
    }
  };
}

export const E6_TRANSFORMS = Object.freeze({
  "INV-01": "identity-and-order-permutation",
  "INV-02": "opaque-relation-token-renaming",
  "INV-03": "feature-value-bijection",
  "INV-04": "relation-edge-order-permutation",
  "SHIFT-01": "feature-dropout",
  "SHIFT-02": "directed-star-topology",
  "SHIFT-03": "novel-feature-co-occurrence",
  "SHIFT-04": "partial-entity-visibility"
});

export function generateE6World({ seed = 401, observation = 0, entitiesPerFamily = 3, featurePermutationSeed = seed } = {}) {
  const world = generateWorld({ seed, observation, entitiesPerFamily, featurePermutationSeed });
  return { ...world, transformId: "BASE", category: "baseline" };
}

export function transformE6World(world, transformId, seed = 1) {
  if (!Object.hasOwn(E6_TRANSFORMS, transformId)) throw new RangeError("unknown E6 transform: " + transformId);
  const next = cloneWorld(world);
  const { snapshot, evaluatorTruth } = next;
  let idMap = null;
  const ids = snapshot.entities.map(entity => entity.id);
  if (transformId === "INV-01") {
    const mapping = new Map(ids.map(id => [id, "opaque-entity-" + hash(seed, hashText(id)).toString(36)]));
    idMap = Object.fromEntries(mapping);
    snapshot.entities = shuffle(snapshot.entities, seed).map(entity => ({ ...entity, id: mapping.get(entity.id) }));
    snapshot.relations = shuffle(snapshot.relations, seed ^ 0x45d9f3b).map(edge => ({ ...edge, source: mapping.get(edge.source), target: mapping.get(edge.target) }));
    const truth = {};
    for (const [id, label] of Object.entries(evaluatorTruth.latentById)) truth[mapping.get(id)] = label;
    evaluatorTruth.latentById = truth;
    evaluatorTruth.relationKinds = snapshot.relations.map(edge => ({ source: edge.source, target: edge.target, kind: truth[edge.source] + "-to-" + truth[edge.target] }));
  } else if (transformId === "INV-02") {
    snapshot.relations = snapshot.relations.map(edge => ({ ...edge, type: "renamed-relation-" + hash(seed, hashText(edge.type)).toString(36) }));
  } else if (transformId === "INV-03") {
    snapshot.entities = snapshot.entities.map(entity => ({
      ...entity,
      features: Object.fromEntries(Object.entries(entity.features).map(([key, value]) => [key, "bijective-value-" + hash(seed, hashText(String(value))).toString(36)]))
    }));
  } else if (transformId === "INV-04") {
    snapshot.relations = shuffle(snapshot.relations, seed);
  } else if (transformId === "SHIFT-01") {
    snapshot.entities = snapshot.entities.map((entity, index) => {
      const entries = Object.entries(entity.features);
      const kept = entries.filter((_, featureIndex) => hash(seed, index * 97 + featureIndex) % 3 !== 0);
      return { ...entity, features: Object.fromEntries(kept.length ? kept : [entries[0]]) };
    });
  } else if (transformId === "SHIFT-02") {
    const hub = ids[hash(seed, ids.length) % ids.length];
    const leaves = ids.filter(id => id !== hub);
    snapshot.relations = leaves.map(target => ({ source: hub, target, type: "opaque-star-relation" }));
    evaluatorTruth.relationKinds = snapshot.relations.map(edge => ({ source: edge.source, target: edge.target, kind: evaluatorTruth.latentById[edge.source] + "-to-" + evaluatorTruth.latentById[edge.target] }));
  } else if (transformId === "SHIFT-03") {
    snapshot.entities = snapshot.entities.map((entity, index) => {
      if (index % 2 !== 0) return entity;
      const features = { ...entity.features };
      features["novel-composition-" + hash(seed, index).toString(36)] = "novel-value";
      return { ...entity, features };
    });
  } else if (transformId === "SHIFT-04") {
    const visible = new Set(shuffle(ids, seed).filter((_, index) => index % 3 !== 0));
    snapshot.entities = snapshot.entities.filter(entity => visible.has(entity.id));
    snapshot.relations = snapshot.relations.filter(edge => visible.has(edge.source) && visible.has(edge.target));
    evaluatorTruth.latentById = Object.fromEntries(Object.entries(evaluatorTruth.latentById).filter(([id]) => visible.has(id)));
    evaluatorTruth.relationKinds = snapshot.relations.map(edge => ({ source: edge.source, target: edge.target, kind: evaluatorTruth.latentById[edge.source] + "-to-" + evaluatorTruth.latentById[edge.target] }));
  }
  snapshot.observationId = world.snapshot.observationId + "-" + transformId.toLowerCase();
  return { snapshot, evaluatorTruth, transformId, category: transformId.startsWith("INV") ? "invariance" : "distribution-shift", ...(idMap ? { idMap } : {}) };
}
function hashText(value) {
  let hash = 2166136261;
  for (const char of String(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}
