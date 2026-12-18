// Evaluator-only synthetic world. Latent class IDs are returned separately and never enter learner snapshots.
const definitions = [
  { latent: "latent-A", keys: ["opaque-feature-11", "opaque-feature-12"] },
  { latent: "latent-B", keys: ["opaque-feature-21", "opaque-feature-22"] },
  { latent: "latent-C", keys: ["opaque-feature-31", "opaque-feature-32"] }
];

function hash(seed, value) {
  let x = (seed ^ value) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}

export function generateWorld({ seed = 1, observation = 0, entitiesPerFamily = 2, vocabularyEpoch = 0, omitFeatureRate = 0 } = {}) {
  if (!Number.isInteger(seed) || !Number.isInteger(observation) || !Number.isInteger(entitiesPerFamily) || entitiesPerFamily < 1) {
    throw new TypeError("seed/observation must be integers and entitiesPerFamily must be a positive integer");
  }
  if (omitFeatureRate < 0 || omitFeatureRate >= 1) throw new RangeError("omitFeatureRate must be in [0, 1)");
  const entities = [], latentById = {}, groups = definitions.map(() => []);
  for (let familyIndex = 0; familyIndex < definitions.length; familyIndex += 1) {
    const definition = definitions[familyIndex];
    for (let index = 0; index < entitiesPerFamily; index += 1) {
      const id = `w${seed}-o${observation}-f${familyIndex}-e${index}`;
      const features = {};
      definition.keys.forEach((key, featureIndex) => {
        const keep = hash(seed + observation + vocabularyEpoch, familyIndex * 100 + index * 10 + featureIndex) / 0xffffffff >= omitFeatureRate;
        if (keep) features[`opaque-feature-${vocabularyEpoch}-${key.split("-").at(-1)}`] = hash(seed, observation * 1000 + familyIndex * 100 + index * 10 + featureIndex) % 5;
      });
      if (Object.keys(features).length === 0) features[`opaque-feature-${vocabularyEpoch}-${definition.keys[0].split("-").at(-1)}`] = 0;
      const entity = { id, features };
      entities.push(entity);
      groups[familyIndex].push(entity);
      latentById[id] = definition.latent;
    }
  }
  const relationA = `opaque-rel-${(seed + observation) % 7}-x`;
  const relationB = `opaque-rel-${(seed * 3 + observation) % 11}-y`;
  const relations = [];
  for (let index = 0; index < entitiesPerFamily; index += 1) {
    relations.push({ source: groups[0][index].id, target: groups[1][index].id, type: relationA });
    relations.push({ source: groups[1][index].id, target: groups[2][index].id, type: relationB });
  }
  return {
    snapshot: { observationId: `seed-${seed}-observation-${observation}`, entities, relations },
    evaluatorTruth: {
      latentById,
      relationKinds: relations.map(relation => ({
        source: relation.source, target: relation.target,
        kind: `${latentById[relation.source]}-to-${latentById[relation.target]}`
      }))
    }
  };
}
