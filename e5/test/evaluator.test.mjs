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
  assert.equal(new Set(world.snapshot.entities.map(entity => Object.keys(entity.features).join("|"))).size, 3);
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
  for (const key of ["featureKeyOnlyBaseline", "keyValueBaseline", "graphRoleOnlyBaseline", "nearestNeighbourBaseline", "combinedStructuralBaseline", "shuffledLabelBaseline"]) {
    assert.ok(Number.isInteger(result.metrics[key].actualPositivePairs), key + " must expose raw denominators");
    assert.ok(Number.isInteger(result.metrics[key].predictedPositivePairs), key + " must expose predicted pairs");
  }
  assert.equal(result.metrics.featureKeyOnlyBaseline.f1, 1);
  assert.ok(result.metrics.graphRoleOnlyBaseline.f1 < result.metrics.featureKeyOnlyBaseline.f1);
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
  assert.equal(suite.aggregate.featureKeyOnlyBaselineF1, 1);
  assert.ok(suite.aggregate.graphRoleOnlyBaselineF1 < suite.aggregate.featureKeyOnlyBaselineF1);
});

test("complete feature-token replacement causes conservative new-family discovery, not false transfer", () => {
  const result = evaluateHeldOut({ seed: 31, trainObservations: 3, heldOutObservations: 2, entitiesPerFamily: 2, heldOutVocabularyEpoch: 1 });
  assert.equal(result.familyCountAfterTraining, 3);
  assert.equal(result.newFamiliesDuringHeldOut, 3);
  assert.equal(result.metrics.learner.f1, 1);
  assert.equal(result.protocol.learnerReceivedLatentTruth, false);
  assert.equal(result.diagnostics.abstentionCalibration.abstentionRate, 1);
  assert.equal(result.diagnostics.abstentionCalibration.assignedEntities, 0);
  assert.equal(result.diagnostics.abstentionCalibration.brierScore, null);
});
