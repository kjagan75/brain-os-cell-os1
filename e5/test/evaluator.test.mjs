import test from "node:test";
import assert from "node:assert/strict";
import { evaluateHeldOut, evaluateSeedSuite } from "../src/evaluator.mjs";
import { generateWorld } from "../src/world-generator.mjs";

test("world generator keeps latent truth outside the learner snapshot", () => {
  const world = generateWorld({ seed: 9, observation: 0 });
  assert.equal(world.snapshot.entities.length, 6);
  assert.equal(Object.keys(world.evaluatorTruth.latentById).length, 6);
  assert.ok(world.snapshot.entities.every(entity => !("latent" in entity) && !("class" in entity)));
  assert.ok(world.snapshot.entities.every(entity => Object.keys(entity.features).every(key => key.startsWith("opaque-feature-"))));
  const roles = new Map(world.snapshot.entities.map(entity => [entity.id, { in: 0, out: 0 }]));
  for (const edge of world.snapshot.relations) { roles.get(edge.source).out += 1; roles.get(edge.target).in += 1; }
  assert.ok([...roles.values()].every(role => role.in === 1 && role.out === 1));
  assert.equal(new Set(world.snapshot.entities.map(entity => Object.keys(entity.features).join("|"))).size, 6);
  const tokenFamilies = new Map();
  for (const entity of world.snapshot.entities) for (const key of Object.keys(entity.features)) {
    const families = tokenFamilies.get(key) ?? new Set();
    families.add(world.evaluatorTruth.latentById[entity.id]);
    tokenFamilies.set(key, families);
  }
  assert.ok([...tokenFamilies.values()].every(families => families.size === 2), "each opaque feature token must occur in two latent families");
});

test("held-out evaluation uses disjoint identities and reports baselines with denominators", () => {
  const result = evaluateHeldOut({ seed: 17, trainObservations: 3, heldOutObservations: 2, entitiesPerFamily: 2 });
  assert.equal(result.protocol.learnerReceivedLatentTruth, false);
  assert.equal(result.protocol.disjointEntityIdentities, true);
  assert.equal(result.protocol.disjointWorldSeeds, true);
  assert.notEqual(result.protocol.seed, result.protocol.heldOutSeed);
  assert.equal(result.heldOutEntityCount, 12);
  assert.equal(result.diagnostics.evidenceTrace.familySupportReferencesConsistent, true);
  assert.equal(result.diagnostics.evidenceTrace.relationSupportReferencesConsistent, true);
  assert.equal(result.diagnostics.discoveryCostObservations, 1);
  assert.equal(result.diagnostics.abstentionCalibration.abstentionRate, 0);
  assert.equal(result.diagnostics.abstentionCalibration.assignedEntities, 12);
  assert.ok(result.diagnostics.abstentionCalibration.brierScore >= 0);
  assert.ok(result.diagnostics.abstentionCalibration.expectedCalibrationError >= 0);
  for (const key of ["learner", "exactSignatureBaseline", "identityMemorisationBaseline"]) {
    const metric = result.metrics[key];
    assert.ok(metric.precision >= 0 && metric.precision <= 1);
    assert.ok(metric.recall >= 0 && metric.recall <= 1);
    assert.ok(metric.f1 >= 0 && metric.f1 <= 1);
    assert.ok(Number.isInteger(metric.actualPositivePairs));
    assert.ok(Number.isInteger(metric.predictedPositivePairs));
  }
  const relation = result.metrics.learnerRelationPatterns;
  assert.ok(relation.precision >= 0 && relation.precision <= 1);
  assert.ok(relation.recall >= 0 && relation.recall <= 1);
  assert.ok(relation.f1 >= 0 && relation.f1 <= 1);
  assert.ok(Number.isInteger(relation.expectedPatterns));
  assert.ok(Number.isInteger(relation.predictedPatterns));
  assert.ok(result.metrics.learner.recall > 0);
  assert.ok(result.metrics.learnerRelationPatterns.recall > 0);
  assert.ok(result.metrics.learnerRelationPatterns.expectedPatterns >= 2);
  for (const key of ["featureKeyOnlyBaseline", "keyValueBaseline", "graphRoleOnlyBaseline", "nearestNeighbourBaseline", "combinedStructuralBaseline", "shuffledLabelBaseline", "shuffledFeatureControl"]) {
    assert.ok(Number.isInteger(result.metrics[key].actualPositivePairs), key + " must expose raw denominators");
    assert.ok(Number.isInteger(result.metrics[key].predictedPositivePairs), key + " must expose predicted pairs");
  }
  assert.ok(result.metrics.featureKeyOnlyBaseline.f1 < result.metrics.learner.f1);
  assert.ok(result.metrics.graphRoleOnlyBaseline.f1 < result.metrics.featureKeyOnlyBaseline.f1);
  assert.ok(result.metrics.shuffledFeatureControl.f1 < result.metrics.learner.f1);
});

test("same seed and protocol produce reproducible evaluation metrics", () => {
  const a = evaluateHeldOut({ seed: 23 });
  const b = evaluateHeldOut({ seed: 23 });
  assert.deepEqual(a.metrics, b.metrics);
});

test("multi-seed held-out suite reports separate learner and baseline aggregates", () => {
  const suite = evaluateSeedSuite({ seeds: [3, 5, 7] });
  assert.equal(suite.runCount, 3);
  assert.equal(suite.aggregate.learnerFamilyF1, 1);
  assert.equal(suite.aggregate.learnerRelationF1, 1);
  assert.equal(suite.aggregate.identityBaselineF1, 0);
  assert.ok(suite.aggregate.featureKeyOnlyBaselineF1 < suite.aggregate.learnerFamilyF1);
  assert.ok(suite.aggregate.graphRoleOnlyBaselineF1 < suite.aggregate.featureKeyOnlyBaselineF1);
  assert.ok(suite.aggregate.shuffledFeatureControlF1 < suite.aggregate.learnerFamilyF1);
});

test("complete feature-token replacement causes conservative new-family discovery, not false transfer", () => {
  const result = evaluateHeldOut({ seed: 31, trainObservations: 3, heldOutObservations: 2, entitiesPerFamily: 2, heldOutVocabularyEpoch: 1 });
  assert.equal(result.familyCountAfterTraining, 3);
  assert.equal(result.newFamiliesDuringHeldOut, 3);
  assert.equal(result.metrics.learner.f1, 1);
  assert.equal(result.protocol.learnerReceivedLatentTruth, false);
  assert.equal(result.diagnostics.abstentionCalibration.abstentionRate, 1);
  assert.equal(result.diagnostics.abstentionCalibration.assignedEntities, 0);
  assert.equal(result.diagnostics.abstentionCalibration.heldOutEntitiesInNewFamilies, 12);
  assert.equal(result.diagnostics.noveltyRecall, 1);
  assert.equal(result.diagnostics.abstentionCalibration.brierScore, null);
});

test("entity order and identifiers do not expose latent family blocks", () => {
  const world = generateWorld({ seed: 11, observation: 0, entitiesPerFamily: 3 });
  const labels = world.snapshot.entities.map(entity => world.evaluatorTruth.latentById[entity.id]);
  const transitions = labels.slice(1).filter((label, index) => label !== labels[index]).length;
  assert.ok(transitions >= 4, "entity order must interleave latent families");
  assert.ok(world.snapshot.entities.every(entity => !/-e\\d+$/.test(entity.id)), "entity IDs must not expose generation ordinals");
});
test("complete vocabulary epochs use disjoint opaque token sets", () => {
  const original = generateWorld({ seed: 31, featurePermutationSeed: 31, vocabularyEpoch: 0 });
  const shifted = generateWorld({ seed: 100034, featurePermutationSeed: 31, vocabularyEpoch: 1 });
  const tokens = world => new Set(world.snapshot.entities.flatMap(entity => Object.keys(entity.features)));
  const left = tokens(original), right = tokens(shifted);
  assert.equal([...left].filter(token => right.has(token)).length, 0);
});
test("opaque feature-family associations are permuted between worlds, not encoded by token suffixes", () => {
  const a = generateWorld({ seed: 11, featurePermutationSeed: 11 });
  const b = generateWorld({ seed: 23, featurePermutationSeed: 23 });
  const familyTokens = world => {
    const result = new Map();
    for (const entity of world.snapshot.entities) {
      const latent = world.evaluatorTruth.latentById[entity.id];
      const tokens = [...Object.keys(entity.features)].sort().join("|");
      result.set(latent, tokens);
    }
    return result;
  };
  const left = familyTokens(a), right = familyTokens(b);
  for (const family of ["latent-A", "latent-B", "latent-C"]) assert.notEqual(left.get(family), right.get(family));
});
