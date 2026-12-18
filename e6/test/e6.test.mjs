import test from "node:test";
import assert from "node:assert/strict";
import { generateE6World, transformE6World, E6_TRANSFORMS } from "../src/environment-suite.mjs";
import { evaluateInvariance, evaluateShift, evaluateSequential, evaluateE6Suite } from "../src/evaluator.mjs";

test("E6 world keeps latent truth outside observations", () => {
  const world = generateE6World({ seed: 401, observation: 0 });
  assert.equal(world.category, "baseline");
  assert.equal(world.snapshot.entities.length, 9);
  assert.equal(Object.keys(world.evaluatorTruth.latentById).length, 9);
  assert.ok(world.snapshot.entities.every(entity => !("latent" in entity) && !("class" in entity)));
});

test("all invariance transformations preserve evaluator labels and valid graph endpoints", () => {
  const world = generateE6World({ seed: 401, observation: 0 });
  for (const id of ["INV-01", "INV-02", "INV-03", "INV-04"]) {
    const changed = transformE6World(world, id, 19);
    assert.equal(changed.category, "invariance");
    assert.equal(changed.snapshot.entities.length, world.snapshot.entities.length);
    assert.deepEqual(Object.values(changed.evaluatorTruth.latentById).sort(), Object.values(world.evaluatorTruth.latentById).sort());
    const ids = new Set(changed.snapshot.entities.map(entity => entity.id));
    assert.ok(changed.snapshot.relations.every(edge => ids.has(edge.source) && ids.has(edge.target)));
    if (id === "INV-01") {
      assert.equal(Object.keys(changed.idMap).length, world.snapshot.entities.length);
      for (const [before, after] of Object.entries(changed.idMap)) assert.equal(world.evaluatorTruth.latentById[before], changed.evaluatorTruth.latentById[after]);
    }
  }
});

test("distribution shifts are explicit and preserve valid observable snapshots", () => {
  const world = generateE6World({ seed: 409, observation: 0 });
  for (const id of ["SHIFT-01", "SHIFT-02", "SHIFT-03", "SHIFT-04"]) {
    const changed = transformE6World(world, id, 23);
    assert.equal(changed.category, "distribution-shift");
    const ids = new Set(changed.snapshot.entities.map(entity => entity.id));
    assert.ok(changed.snapshot.relations.every(edge => ids.has(edge.source) && ids.has(edge.target)));
    assert.ok(Object.keys(changed.evaluatorTruth.latentById).every(entityId => ids.has(entityId)));
    if (id === "SHIFT-04") assert.ok(changed.snapshot.entities.length < world.snapshot.entities.length);
    if (id === "SHIFT-03") assert.ok(changed.snapshot.entities.some(entity => Object.keys(entity.features).some(key => key.startsWith("novel-composition-"))));
    if (id === "SHIFT-02") assert.equal(changed.snapshot.relations.length, world.snapshot.entities.length - 1);
  }
});

test("invariance evaluator preserves pairwise assignments for meaning-preserving changes", () => {
  const result = evaluateInvariance({ seed: 601, trainObservations: 3, entitiesPerFamily: 3 });
  for (const id of ["INV-01", "INV-02", "INV-03", "INV-04"]) {
    assert.equal(result[id].assignmentAgreement.agreement, 1, id);
    assert.equal(result[id].transformedMetrics.f1, 1, id);
  }
});

test("shift evaluation publishes denominators, coverage and evidence trace", () => {
  for (const id of ["SHIFT-01", "SHIFT-02", "SHIFT-03", "SHIFT-04"]) {
    const result = evaluateShift({ seed: 701, transformId: id });
    assert.equal(result.protocol.learnerReceivedLatentTruth, false);
    assert.equal(result.protocol.disjointWorldSeeds, true);
    assert.ok(result.learner.metrics.actualPositivePairs >= 0);
    assert.ok(result.learner.metrics.predictedPositivePairs >= 0);
    assert.ok(result.learner.coverage >= 0 && result.learner.coverage <= 1);
    assert.ok(result.learner.abstentionRate >= 0 && result.learner.abstentionRate <= 1);
    assert.equal(typeof result.learner.evidenceTrace, "boolean");
    assert.ok(Number.isInteger(result.baselines.identity.actualPositivePairs));
    assert.ok(Number.isFinite(result.baselines.keyValueSignature.f1));
    assert.ok(Number.isFinite(result.baselines.graphRoleOnly.f1));
    assert.ok(Number.isFinite(result.baselines.featureKeyPlusGraphRole.f1));
    assert.ok(Number.isFinite(result.baselines.shuffledFeatureControl.f1));
    assert.equal(result.novelty.semanticNoveltyEvaluated, false);
    assert.equal(result.novelty.falseNoveltyRate, null);
    assert.equal(result.novelty.falsePositiveNovelFeatureTokenCount, null);
    assert.ok(Number.isInteger(result.novelty.falseNegativeNovelFeatureTokenCount));
  }
  const novel = evaluateShift({ seed: 701, transformId: "SHIFT-03" });
  assert.equal(novel.novelty.exactVocabularyAccountingCoverage, 1);
  assert.equal(novel.novelty.semanticNoveltyEvaluated, false);
  assert.equal(novel.novelty.falseNoveltyRate, null);
  assert.equal(novel.novelty.measurement, "exact-feature-token-vocabulary-membership-only");
});



test("single feature shared across multiple learned families is treated as ambiguous", async () => {
  const { OpenWorldLearner } = await import("../../e5/src/open-world-learner.mjs");
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  for (let observation = 0; observation < 3; observation += 1) {
    learner.observe(generateE6World({ seed: 1009, observation, entitiesPerFamily: 3 }).snapshot);
  }
  const families = learner.summary().families;
  const tokenSets = families.map(family => new Set(family.prototypeTokens.filter(token => token.startsWith("feature:"))));
  const shared = [...tokenSets[0]].find(token => tokenSets.slice(1).filter(tokens => tokens.has(token)).length > 0);
  assert.ok(shared, "fixture must contain a feature token shared by multiple families");
  const key = shared.slice("feature:".length);
  const result = learner.observe({
    observationId: "ambiguous-single-token",
    entities: [{ id: "ambiguous-entity", features: { [key]: "unknown-value" } }],
    relations: []
  });
  assert.equal(result.assignmentDiagnostics["ambiguous-entity"].abstainedFromExistingFamilies, true);
  assert.equal(result.assignmentDiagnostics["ambiguous-entity"].abstentionReason, "insufficient-distinctive-feature-evidence");
});

test("learner retains multiple observed structural exemplars for partial and role-shift matching", async () => {
  const { OpenWorldLearner } = await import("../../e5/src/open-world-learner.mjs");
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  for (let observation = 0; observation < 3; observation += 1) {
    learner.observe(generateE6World({ seed: 911, observation, entitiesPerFamily: 3 }).snapshot);
  }
  const families = learner.summary().families;
  assert.equal(families.length, 3);
  assert.ok(families.every(family => family.prototypeVariantCount >= 2));
});

test("sequential evaluation records adaptation and retention without losing evidence provenance", () => {
  const result = evaluateSequential({ seed: 801 });
  assert.deepEqual(result.protocol.phases, ["train", "baseline-test", "repeated-topology-shift", "return-to-baseline"]);
  assert.ok(Number.isFinite(result.retention.delta));
  assert.equal(result.shiftTrace.length, 3);
  assert.equal(result.returnTrace.length, 2);
  assert.equal(result.evidenceTraceConsistent, true);
});

test("multi-seed E6 report contains all frozen gates and deterministic results", () => {
  const a = evaluateE6Suite({ seeds: [13, 29] });
  const b = evaluateE6Suite({ seeds: [13, 29] });
  assert.deepEqual(a, b);
  assert.equal(a.protocol.runCount, 2);
  assert.deepEqual(Object.keys(a.invariance).sort(), ["INV-01", "INV-02", "INV-03", "INV-04"]);
  assert.deepEqual(Object.keys(a.distributionShifts).sort(), ["SHIFT-01", "SHIFT-02", "SHIFT-03", "SHIFT-04"]);
  assert.equal(a.sequential.evidenceTraceConsistent, true);
  assert.equal(a.sequential.shiftAdaptationSuccessRate, 1);
  assert.equal(a.sequential.baselineRecoverySuccessRate, 1);
  for (const shift of Object.values(a.distributionShifts)) {
    assert.equal(shift.totalFalseMergePairs, 0, "E6 must not silently merge across tested shifts");
    assert.ok(shift.totalActualPositivePairs >= shift.totalTruePositivePairs);
    assert.ok(shift.totalPredictedPositivePairs >= shift.totalTruePositivePairs);
    assert.ok(Number.isFinite(shift.meanKeyValueSignatureBaselineF1));
    assert.ok(Number.isFinite(shift.meanGraphRoleBaselineF1));
    assert.ok(Number.isFinite(shift.meanFeatureKeyPlusGraphRoleBaselineF1));
    assert.ok(Number.isFinite(shift.meanShuffledFeatureControlF1));
    assert.ok(shift.meanFamilyF1 > shift.meanGraphRoleBaselineF1,
      "learner must beat the graph-role-only baseline on the frozen seed suite");
    assert.ok(shift.meanFamilyF1 > shift.meanFeatureKeyPlusGraphRoleBaselineF1,
      "learner must beat the combined simple-cue baseline on the frozen seed suite");
    assert.equal(shift.semanticNoveltyEvaluated, false);
    assert.ok(shift.meanExactVocabularyAccountingCoverage === null ||
      (shift.meanExactVocabularyAccountingCoverage >= 0 && shift.meanExactVocabularyAccountingCoverage <= 1));
  }
});
