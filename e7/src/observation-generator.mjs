const scalar = value => value === null || typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));

function validateWorld(world) {
  if (!world || typeof world !== "object" || !Array.isArray(world.entities) || !Array.isArray(world.relations)) {
    throw new TypeError("world must contain entities and relations");
  }
  const ids = new Set();
  for (const entity of world.entities) {
    if (!entity || typeof entity.id !== "string" || !entity.id || ids.has(entity.id)) {
      throw new TypeError("latent entity IDs must be unique non-empty strings");
    }
    ids.add(entity.id);
    if (!entity.facts || typeof entity.facts !== "object" || Array.isArray(entity.facts)) {
      throw new TypeError("entity facts must be an object");
    }
    for (const value of Object.values(entity.facts)) {
      if (!scalar(value)) throw new TypeError("world facts must be scalar");
    }
    if (entity.absentFacts !== undefined && (!Array.isArray(entity.absentFacts) ||
      entity.absentFacts.some(key => typeof key !== "string" || Object.hasOwn(entity.facts, key)))) {
      throw new TypeError("absentFacts must contain keys not present in facts");
    }
  }
  for (const relation of world.relations) {
    if (!relation || !ids.has(relation.source) || !ids.has(relation.target) ||
      typeof relation.type !== "string" || !relation.type) {
      throw new TypeError("relations must reference existing entities and an opaque type");
    }
  }
}

function randomFor(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function validateRate(value, name) {
  if (typeof value !== "number" || value < 0 || value > 1) throw new RangeError(`${name} must be in [0, 1]`);
}

function opaqueTrackToken(seed, episodeId, latentId) {
  const input = `${seed}:${episodeId}:${latentId}`;
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) hash = Math.imul(hash ^ input.charCodeAt(index), 16777619);
  return `sensor-track-${(hash >>> 0).toString(36)}`;
}

function noisyValue(value) {
  if (typeof value === "boolean") return !value;
  if (typeof value === "number") return value + 1;
  if (typeof value === "string") return `contradictory:${value}`;
  return value;
}

/**
 * Produces one learner-visible frame. The evaluator retains `world`; the
 * returned object contains only facts that survived the observation process.
 * Entity IDs are frame-local sensor labels, not latent-world identities.
 */
export function observeWorld(world, {
  seed = 1,
  tick = 0,
  episodeId = "episode-0",
  mechanism = "mcar",
  hideRate = 0.5,
  contextKey,
  contextValue,
  mnarKey,
  mnarValue,
  delayedFacts = {},
  entityVisibility = 1,
  relationVisibility = 1,
  contradictionRate = 0,
  tracking = false,
  visibleEntityIds
} = {}) {
  validateWorld(world);
  if (!Number.isInteger(seed) || !Number.isInteger(tick) || tick < 0) throw new RangeError("seed and non-negative integer tick are required");
  if (typeof episodeId !== "string" || !episodeId.trim()) throw new TypeError("episodeId must be a non-empty opaque provenance token");
  if (!["mcar", "mar", "mnar", "delayed", "intermittent", "contradictory"].includes(mechanism)) {
    throw new RangeError("unsupported observation mechanism");
  }
  validateRate(hideRate, "hideRate");
  validateRate(entityVisibility, "entityVisibility");
  validateRate(relationVisibility, "relationVisibility");
  validateRate(contradictionRate, "contradictionRate");
  if (typeof tracking !== "boolean") throw new TypeError("tracking must be boolean");
  if (mechanism === "mar" && (typeof contextKey !== "string" || !contextKey)) throw new TypeError("MAR requires contextKey");
  if (mechanism === "mnar" && (typeof mnarKey !== "string" || !mnarKey)) throw new TypeError("MNAR requires mnarKey");

  const random = randomFor((seed ^ Math.imul(tick + 1, 0x85ebca6b)) >>> 0);
  const forcedVisible = visibleEntityIds ? new Set(visibleEntityIds) : null;
  const sensorRandom = randomFor((seed ^ Math.imul(tick + 1, 0x9e3779b9)) >>> 0);
  const issuedLabels = new Set();
  const visible = [];
  for (let index = 0; index < world.entities.length; index += 1) {
    const entity = world.entities[index];
    const isVisible = forcedVisible
      ? forcedVisible.has(entity.id)
      : mechanism === "intermittent" ? random() < entityVisibility : true;
    if (isVisible) {
      let label;
      do { label = `frame-${tick}-sensor-${Math.floor(sensorRandom() * 1_000_000_000)}`; } while (issuedLabels.has(label));
      issuedLabels.add(label);
      visible.push({ entity, index, observationId: label });
    }
  }
  const localIdByLatentId = new Map(visible.map(item => [item.entity.id, item.observationId]));

  const entities = visible.map(({ entity, observationId }) => {
    const facts = {};
    const keys = [...new Set([...Object.keys(entity.facts), ...(entity.absentFacts ?? [])])].sort();
    for (const key of keys) {
      const isAbsent = (entity.absentFacts ?? []).includes(key);
      const value = isAbsent ? undefined : entity.facts[key];
      let hidden = false;
      if (mechanism === "mcar") hidden = random() < hideRate;
      if (mechanism === "mar" && key !== contextKey && entity.facts[contextKey] === contextValue) hidden = random() < hideRate;
      if (mechanism === "mnar" && key === mnarKey && value === mnarValue) hidden = random() < hideRate;
      if (mechanism === "delayed" && tick < (delayedFacts[key] ?? 0)) hidden = true;
      if (hidden) continue;

      if (isAbsent) {
        facts[key] = { status: "absent" };
      } else {
        const observedValue = mechanism === "contradictory" && random() < contradictionRate ? noisyValue(value) : value;
        facts[key] = { status: "present", value: observedValue };
      }
    }
    return tracking
      ? { id: observationId, trackToken: opaqueTrackToken(seed, episodeId, entity.id), facts }
      : { id: observationId, facts };
  });

  const relations = world.relations
    .filter(relation => localIdByLatentId.has(relation.source) &&
      localIdByLatentId.has(relation.target) &&
      (mechanism !== "intermittent" || random() < relationVisibility))
    .map(relation => ({
      source: localIdByLatentId.get(relation.source),
      target: localIdByLatentId.get(relation.target),
      type: relation.type
    }));

  return {
    observationId: `${episodeId}-observation-${tick}`,
    tick,
    entities,
    relations
  };
}
