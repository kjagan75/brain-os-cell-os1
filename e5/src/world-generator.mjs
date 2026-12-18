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
  const entities = [], latentById = {};
  for (let familyIndex = 0; familyIndex < definitions.length; familyIndex += 1) {
    const definition = definitions[familyIndex];
    for (let index = 0; index < entitiesPerFamily; index += 1) {
      const id = `w${seed}-o${observation}-f${familyIndex}-e${index}`;
      const features = {};
      definition.keys.forEach((key, featureIndex) => {
        const keep = hash(seed + observation + vocabularyEpoch, familyIndex * 100 + index * 10 + featureIndex) / 0xffffffff >= omitFeatureRate;
        if (keep) features[key] = (hash(seed, observation * 1000 + familyIndex * 100 + index * 10 + featureIndex) % 5);
      });
      // One shared structural marker per latent family; values vary and carry no class label.
      if (Object.keys(features).length === 0) features[definition.keys[0]] = 0;
      entities.push({ id, features });
      latentById[id] = definition.latent;
    }
  }
  const first = entities.filter(entity => latentById[entity.id] === "latent-A");
  const second = entities.filter(entity => latentById[entity.id] === "latent-B");
  const third = entities.filter(entity => latentById[entity.id] === "latent-C");
  const relationA = `opaque-rel-${(seed + observation) % 7}-x`;
  const relationB = `opaque-rel-${(seed * 3 + observation) % 11}-y`;
  const relations = [
    { source: first[0].id, target: second[0].id, type: relationA },
    { source: second[0].id, target: third[0].id, type: relationB }
  ];
  return {
    snapshot: { observationId: `seed-${seed}-observation-${observation}`, entities, relations },
    evaluatorTruth: { latentById, relationKinds: { [JSON.stringify([first[0].id, second[0].id])]: "latent-A-to-B", [JSON.stringify([second[0].id, third[0].id])]: "latent-B-to-C" } }
  };
}
