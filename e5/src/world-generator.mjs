// Evaluator-only synthetic worlds. Latent truth never enters learner snapshots.
// Feature tokens are opaque and randomly permuted across latent families. Entity order
// and identifiers are independently shuffled; graph roles are balanced across families.
function hash(seed, value) {
  let x = (seed ^ value) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}
function shuffled(values, seed) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = hash(seed, i) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function generateWorld({ seed = 1, observation = 0, entitiesPerFamily = 2, vocabularyEpoch = 0, featurePermutationSeed = seed, omitFeatureRate = 0 } = {}) {
  if (!Number.isInteger(seed) || !Number.isInteger(observation) || !Number.isInteger(entitiesPerFamily) || entitiesPerFamily < 1) throw new TypeError('seed/observation must be integers and entitiesPerFamily must be a positive integer');
  if (!Number.isInteger(vocabularyEpoch) || vocabularyEpoch < 0) throw new RangeError('vocabularyEpoch must be a non-negative integer');
  if (!Number.isInteger(featurePermutationSeed)) throw new TypeError('featurePermutationSeed must be an integer');
  if (typeof omitFeatureRate !== 'number' || omitFeatureRate < 0 || omitFeatureRate >= 1) throw new RangeError('omitFeatureRate must be in [0, 1)');
  const familyOrder = shuffled([0, 1, 2], hash(seed, observation + 17));
  const tokenPool = shuffled(Array.from({ length: 64 }, (_, i) => 'opaque-feature-' + hash(featurePermutationSeed + vocabularyEpoch * 65537, i + 1).toString(36)), featurePermutationSeed + vocabularyEpoch + 991);
  const entities = [], latentById = {};
  let ordinal = 0;
  for (const familyIndex of familyOrder) for (let index = 0; index < entitiesPerFamily; index += 1) {
    const entityKey = observation * 1009 + ordinal + 1;
    const id = 'entity-' + hash(seed, entityKey).toString(36) + '-' + hash(seed ^ 0x27d4eb2d, entityKey).toString(36);
    // Every token is shared by two latent families. Family identity is encoded only
    // by overlapping co-occurrence structure; each family has two feature variants.
    const familyPatterns = [
      [[0, 1, 2], [0, 1, 3]],
      [[2, 3, 4], [2, 3, 5]],
      [[0, 4, 5], [1, 4, 5]]
    ];
    const variant = (index + observation) % 2;
    const featureKeys = familyPatterns[familyIndex][variant].map(tokenIndex => tokenPool[tokenIndex]);
    const features = {};
    featureKeys.forEach((key, featureIndex) => {
      if (hash(seed + observation, ordinal * 31 + featureIndex + 1) / 0xffffffff >= omitFeatureRate) features[key] = hash(seed ^ vocabularyEpoch, ordinal * 101 + featureIndex + 3) % 5;
    });
    if (Object.keys(features).length === 0) features[featureKeys[0]] = 0;
    entities.push({ id, features });
    latentById[id] = 'latent-' + String.fromCharCode(65 + familyIndex);
    ordinal += 1;
  }
  // Shuffle the exposed entity array independently of the latent family construction order.
  const shuffledEntities = shuffled(entities, hash(seed ^ 0x27d4eb2d, observation + 51));
  // A separately shuffled directed ring gives every entity one incoming and one outgoing edge.
  const ring = shuffled(shuffledEntities, hash(seed ^ 0x5f3759df, observation + 73));
  const relationType = 'opaque-rel-' + hash(seed + vocabularyEpoch, observation + 5).toString(36);
  const relations = ring.map((entity, index) => ({ source: entity.id, target: ring[(index + 1) % ring.length].id, type: relationType }));
  return {
    snapshot: { observationId: 'seed-' + seed + '-observation-' + observation, entities: shuffledEntities, relations },
    evaluatorTruth: {
      latentById,
      relationKinds: relations.map(relation => ({ source: relation.source, target: relation.target, kind: latentById[relation.source] + '-to-' + latentById[relation.target] }))
    }
  };
}
