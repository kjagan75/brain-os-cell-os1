import { OpenWorldLearner } from "../../e5/src/open-world-learner.mjs";
import { generateE6World, transformE6World, E6_TRANSFORMS } from "./environment-suite.mjs";

function pairMetrics(assignments, truth) {
  const ids = Object.keys(truth);
  let predicted = 0, actual = 0, correct = 0;
  for (let i = 0; i < ids.length; i += 1) for (let j = i + 1; j < ids.length; j += 1) {
    const sameTruth = truth[ids[i]] === truth[ids[j]];
    const samePrediction = assignments[ids[i]] === assignments[ids[j]];
    if (sameTruth) actual += 1;
    if (samePrediction) predicted += 1;
    if (sameTruth && samePrediction) correct += 1;
  }
  const precision = predicted ? correct / predicted : 0;
  const recall = actual ? correct / actual : 0;
  return {
    precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0,
    actualPositivePairs: actual, predictedPositivePairs: predicted, truePositivePairs: correct,
    falseMergePairs: predicted - correct, falseSplitPairs: actual - correct
  };
}
function trainLearner(seed, observations, entitiesPerFamily) {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  for (let observation = 0; observation < observations; observation += 1) {
    learner.observe(generateE6World({ seed, observation, entitiesPerFamily }).snapshot);
  }
  return learner;
}
function predict(learner, world) {
  const result = learner.observe(world.snapshot);
  return {
    metrics: pairMetrics(result.assignments, world.evaluatorTruth.latentById),
    assignments: result.assignments,
    entityEvidence: world.snapshot.entities.map(entity => ({
      entityId: entity.id,
      evaluatorOnlyLatentFamily: world.evaluatorTruth.latentById[entity.id],
      observedFeatureTokens: Object.keys(entity.features).sort(),
      assignedFamily: result.assignments[entity.id],
      decision: result.assignmentDiagnostics[entity.id].decision,
      similarityConfidence: result.assignmentDiagnostics[entity.id].similarityConfidence,
      similarityMargin: result.assignmentDiagnostics[entity.id].similarityMargin
    })),
    coverage: Object.values(result.assignmentDiagnostics).filter(item => item.decision === "matched-existing").length / world.snapshot.entities.length,
    abstentionRate: Object.values(result.assignmentDiagnostics).filter(item => item.abstainedFromExistingFamilies).length / world.snapshot.entities.length,
    familyCount: result.families.length,
    noveltyEvents: result.novelty.length,
    entityCount: world.snapshot.entities.length,
    relationCount: world.snapshot.relations.length,
    evidenceTrace: result.families.every(family => family.support === family.observationRefs.length) &&
      result.relationPatterns.every(pattern => pattern.support === pattern.observationRefs.length)
  };
}
function pairAgreement(left, right) {
  const ids = Object.keys(left);
  let agreed = 0, total = 0;
  for (let i = 0; i < ids.length; i += 1) for (let j = i + 1; j < ids.length; j += 1) {
    if ((left[ids[i]] === left[ids[j]]) === (right[ids[i]] === right[ids[j]])) agreed += 1;
    total += 1;
  }
  return { agreedPairs: agreed, totalPairs: total, agreement: total ? agreed / total : 1 };
}
function keyBaseline(world) {
  return Object.fromEntries(world.snapshot.entities.map(entity => [entity.id, Object.keys(entity.features).sort().join("|")]));
}
function identityBaseline(world) {
  return Object.fromEntries(world.snapshot.entities.map(entity => [entity.id, entity.id]));
}
function graphRoleBaseline(world) {
  const degree = new Map(world.snapshot.entities.map(entity => [entity.id, { incoming: 0, outgoing: 0 }]));
  for (const edge of world.snapshot.relations) {
    degree.get(edge.source).outgoing += 1;
    degree.get(edge.target).incoming += 1;
  }
  return Object.fromEntries([...degree].map(([id, value]) => [id, `in:${value.incoming}|out:${value.outgoing}`]));
}
function featureRoleBaseline(world) {
  const roles = graphRoleBaseline(world);
  return Object.fromEntries(world.snapshot.entities.map(entity => [
    entity.id,
    JSON.stringify({ features: Object.keys(entity.features).sort(), role: roles[entity.id] })
  ]));
}
function keyValueBaseline(world) {
  return Object.fromEntries(world.snapshot.entities.map(entity => [
    entity.id,
    JSON.stringify(Object.entries(entity.features).sort(([a], [b]) => a.localeCompare(b)))
  ]));
}
function hashText(value) {
  let hash = 2166136261;
  for (const char of String(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}
function shuffledFeatureBaseline(world, seed) {
  const ordered = [...world.snapshot.entities].sort((a, b) =>
    hashText(`${seed}:${a.id}`) - hashText(`${seed}:${b.id}`) || a.id.localeCompare(b.id)
  );
  return Object.fromEntries(ordered.map((entity, index) => {
    const donor = ordered[(index + 1) % ordered.length];
    return [entity.id, JSON.stringify(Object.entries(donor.features).sort(([a], [b]) => a.localeCompare(b)))];
  }));
}

export function evaluateInvariance({ seed = 601, trainObservations = 3, entitiesPerFamily = 3 } = {}) {
  const training = Array.from({ length: trainObservations }, (_, observation) => generateE6World({ seed, observation, entitiesPerFamily }));
  const target = generateE6World({ seed: seed + 100003, observation: 0, entitiesPerFamily, featurePermutationSeed: seed });
  const results = {};
  for (const transformId of ["INV-01", "INV-02", "INV-03", "INV-04"]) {
    const transformed = transformE6World(target, transformId, seed + 7);
    const baseLearner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
    const transformedLearner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
    for (const world of training) {
      baseLearner.observe(world.snapshot);
      transformedLearner.observe(world.snapshot);
    }
    const base = baseLearner.observe(target.snapshot);
    const changed = transformedLearner.observe(transformed.snapshot);
    const mapBack = {};
    if (transformId === "INV-01") {
      for (const entity of target.snapshot.entities) {
        const transformedId = transformed.idMap[entity.id];
        mapBack[entity.id] = changed.assignments[transformedId];
      }
    } else {
      for (const entity of target.snapshot.entities) mapBack[entity.id] = changed.assignments[entity.id];
    }
    const baseAssignments = base.assignments;
    const agreement = pairAgreement(baseAssignments, mapBack);
    results[transformId] = {
      name: E6_TRANSFORMS[transformId],
      category: "invariance",
      assignmentAgreement: agreement,
      baseMetrics: pairMetrics(base.assignments, target.evaluatorTruth.latentById),
      transformedMetrics: pairMetrics(changed.assignments, transformed.evaluatorTruth.latentById),
      entityCount: target.snapshot.entities.length
    };
  }
  return results;
}

export function evaluateShift({ seed = 701, transformId = "SHIFT-01", trainObservations = 3, entitiesPerFamily = 3 } = {}) {
  if (!Object.hasOwn(E6_TRANSFORMS, transformId) || !transformId.startsWith("SHIFT")) throw new RangeError("evaluateShift requires a SHIFT transform");
  const learner = trainLearner(seed, trainObservations, entitiesPerFamily);
  const target = generateE6World({ seed: seed + 100003, observation: 0, entitiesPerFamily, featurePermutationSeed: seed });
  const shifted = transformE6World(target, transformId, seed + 11);
  const prediction = predict(learner, shifted);
  const keyMetrics = pairMetrics(keyBaseline(shifted), shifted.evaluatorTruth.latentById);
  const keyValueMetrics = pairMetrics(keyValueBaseline(shifted), shifted.evaluatorTruth.latentById);
  const graphRoleMetrics = pairMetrics(graphRoleBaseline(shifted), shifted.evaluatorTruth.latentById);
  const featureRoleMetrics = pairMetrics(featureRoleBaseline(shifted), shifted.evaluatorTruth.latentById);
  const shuffledFeatureMetrics = pairMetrics(shuffledFeatureBaseline(shifted, seed + 29), shifted.evaluatorTruth.latentById);
  const identityMetrics = pairMetrics(identityBaseline(shifted), shifted.evaluatorTruth.latentById);
  const trainingTokens = new Set(Array.from({ length: trainObservations }, (_, observation) =>
    generateE6World({ seed, observation, entitiesPerFamily }).snapshot.entities.flatMap(entity => Object.keys(entity.features))
  ).flat());
  const shiftedTokens = new Set(shifted.snapshot.entities.flatMap(entity => Object.keys(entity.features)));
  const novelTokens = [...shiftedTokens].filter(token => !trainingTokens.has(token));
  const detectedTokens = new Set(learner.summary().novelty
    .filter(item => item.kind === "new-feature-token" && item.observation > trainObservations)
    .map(item => item.token));
  const truePositiveNovelTokens = novelTokens.filter(token => detectedTokens.has(token));
  const falseNegativeNovelTokens = novelTokens.filter(token => !detectedTokens.has(token));
  const knownTokensPresent = [...shiftedTokens].filter(token => trainingTokens.has(token));
  // This is exact vocabulary-set accounting, not an independent semantic novelty classifier.
  // Because the learner records a token only on first dictionary insertion, false positives
  // are not estimable from this mechanism and are deliberately reported as null.
  const detectedKnownTokens = knownTokensPresent.filter(token => detectedTokens.has(token));
  return {
    protocol: { seed, heldOutSeed: seed + 100003, trainObservations, entitiesPerFamily, transformId, learnerReceivedLatentTruth: false, disjointWorldSeeds: true },
    category: "distribution-shift",
    name: E6_TRANSFORMS[transformId],
    learner: prediction,
    baselines: {
      featureKeyOnly: keyMetrics,
      keyValueSignature: keyValueMetrics,
      graphRoleOnly: graphRoleMetrics,
      featureKeyPlusGraphRole: featureRoleMetrics,
      shuffledFeatureControl: shuffledFeatureMetrics,
      identity: identityMetrics
    },
    novelty: {
      measurement: "exact-feature-token-vocabulary-membership-only",
      semanticNoveltyEvaluated: false,
      novelFeatureTokenCount: novelTokens.length,
      detectedNovelFeatureTokenCount: truePositiveNovelTokens.length,
      falseNegativeNovelFeatureTokenCount: falseNegativeNovelTokens.length,
      knownFeatureTokenCount: knownTokensPresent.length,
      knownTokensIncorrectlyFlagged: detectedKnownTokens.length,
      recall: novelTokens.length ? truePositiveNovelTokens.length / novelTokens.length : null,
      falsePositiveNovelFeatureTokenCount: null,
      falseNoveltyRate: null
    },
    limitations: transformId === "SHIFT-03" ? "New feature combinations are not evidence of shared semantics; candidate family formation is not semantic transfer." : null
  };
}

export function evaluateSequential({ seed = 801, trainObservations = 3, entitiesPerFamily = 3, shiftObservations = 3, returnObservations = 2 } = {}) {
  const learner = trainLearner(seed, trainObservations, entitiesPerFamily);
  const targetSeed = seed + 100003;
  const baseline = generateE6World({ seed: targetSeed, observation: 0, entitiesPerFamily, featurePermutationSeed: seed });
  const baselineResult = predict(learner, baseline);
  const shiftTrace = [];
  for (let observation = 0; observation < shiftObservations; observation += 1) {
    const world = generateE6World({ seed: targetSeed + 1, observation, entitiesPerFamily, featurePermutationSeed: seed });
    shiftTrace.push(predict(learner, transformE6World(world, "SHIFT-02", seed + 17 + observation)));
  }
  const returnTrace = [];
  for (let observation = 0; observation < returnObservations; observation += 1) {
    const world = generateE6World({ seed: targetSeed + 2, observation, entitiesPerFamily, featurePermutationSeed: seed });
    returnTrace.push(predict(learner, world));
  }
  const shiftResult = shiftTrace[shiftTrace.length - 1];
  const returnResult = returnTrace[returnTrace.length - 1];
  const recoveryIndex = returnTrace.findIndex(item => item.metrics.f1 >= 0.9);
  const adaptationIndex = shiftTrace.findIndex(item => item.metrics.f1 >= 0.9);
  return {
    protocol: { seed, trainObservations, shiftObservations, returnObservations, learnerReceivedLatentTruth: false, phases: ["train", "baseline-test", "repeated-topology-shift", "return-to-baseline"] },
    baseline: baselineResult,
    shifted: shiftResult,
    shiftTrace,
    returnToBaseline: returnResult,
    returnTrace,
    adaptation: { observationsToStableShiftPerformance: adaptationIndex >= 0 ? adaptationIndex + 1 : null, thresholdF1: 0.9 },
    recovery: { observationsToBaselineRecovery: recoveryIndex >= 0 ? recoveryIndex + 1 : null, thresholdF1: 0.9 },
    retention: { f1BeforeShift: baselineResult.metrics.f1, f1AfterReturn: returnResult.metrics.f1, delta: returnResult.metrics.f1 - baselineResult.metrics.f1 },
    evidenceTraceConsistent: baselineResult.evidenceTrace && shiftTrace.every(item => item.evidenceTrace) && returnTrace.every(item => item.evidenceTrace)
  };
}

export function evaluateE6Suite({ seeds = [13, 29, 47, 61, 83, 107, 131, 157] } = {}) {
  if (!Array.isArray(seeds) || !seeds.length || seeds.some(seed => !Number.isInteger(seed))) throw new TypeError("seeds must be a non-empty array of integers");
  const invarianceRuns = seeds.map(seed => evaluateInvariance({ seed }));
  const shiftIds = ["SHIFT-01", "SHIFT-02", "SHIFT-03", "SHIFT-04"];
  const shifts = Object.fromEntries(shiftIds.map(id => [id, seeds.map(seed => evaluateShift({ seed, transformId: id }))]));
  const sequentialRuns = seeds.map(seed => evaluateSequential({ seed }));
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  const meanOrNull = values => values.length ? mean(values) : null;
  return {
    schemaVersion: 1,
    protocol: { seeds: [...seeds], runCount: seeds.length, trainHeldOutSeedsDisjoint: true, learnerReceivedLatentTruth: false },
    invariance: Object.fromEntries(["INV-01", "INV-02", "INV-03", "INV-04"].map(id => [id, {
      meanPairAgreement: mean(invarianceRuns.map(run => run[id].assignmentAgreement.agreement)),
      meanTransformedF1: mean(invarianceRuns.map(run => run[id].transformedMetrics.f1)),
      runs: invarianceRuns.map(run => run[id])
    }])),
    distributionShifts: Object.fromEntries(shiftIds.map(id => {
      const runs = shifts[id];
      return [id, {
        meanFamilyF1: mean(runs.map(run => run.learner.metrics.f1)),
        meanCoverage: mean(runs.map(run => run.learner.coverage)),
        meanAbstentionRate: mean(runs.map(run => run.learner.abstentionRate)),
        meanFeatureKeyBaselineF1: mean(runs.map(run => run.baselines.featureKeyOnly.f1)),
        meanKeyValueSignatureBaselineF1: mean(runs.map(run => run.baselines.keyValueSignature.f1)),
        meanGraphRoleBaselineF1: mean(runs.map(run => run.baselines.graphRoleOnly.f1)),
        meanFeatureKeyPlusGraphRoleBaselineF1: mean(runs.map(run => run.baselines.featureKeyPlusGraphRole.f1)),
        meanShuffledFeatureControlF1: mean(runs.map(run => run.baselines.shuffledFeatureControl.f1)),
        totalNovelFeatureTokens: runs.reduce((sum, run) => sum + run.novelty.novelFeatureTokenCount, 0),
        totalDetectedNovelFeatureTokens: runs.reduce((sum, run) => sum + run.novelty.detectedNovelFeatureTokenCount, 0),
        totalFalseNegativeNovelFeatureTokens: runs.reduce((sum, run) => sum + run.novelty.falseNegativeNovelFeatureTokenCount, 0),
        semanticNoveltyEvaluated: false,
        totalActualPositivePairs: runs.reduce((sum, run) => sum + run.learner.metrics.actualPositivePairs, 0),
        totalPredictedPositivePairs: runs.reduce((sum, run) => sum + run.learner.metrics.predictedPositivePairs, 0),
        totalTruePositivePairs: runs.reduce((sum, run) => sum + run.learner.metrics.truePositivePairs, 0),
        totalFalseMergePairs: runs.reduce((sum, run) => sum + run.learner.metrics.falseMergePairs, 0),
        totalFalseSplitPairs: runs.reduce((sum, run) => sum + run.learner.metrics.falseSplitPairs, 0),
        meanNoveltyRecall: meanOrNull(runs.map(run => run.novelty.recall).filter(value => value !== null)),
        runs
      }];
    })),
    sequential: {
      meanBaselineF1: mean(sequentialRuns.map(run => run.baseline.metrics.f1)),
      meanShiftF1: mean(sequentialRuns.map(run => run.shifted.metrics.f1)),
      meanReturnF1: mean(sequentialRuns.map(run => run.returnToBaseline.metrics.f1)),
      meanRetentionDelta: mean(sequentialRuns.map(run => run.retention.delta)),
      shiftAdaptationSuccessRate: sequentialRuns.filter(run => run.adaptation.observationsToStableShiftPerformance !== null).length / sequentialRuns.length,
      meanShiftAdaptationObservations: meanOrNull(sequentialRuns.filter(run => run.adaptation.observationsToStableShiftPerformance !== null).map(run => run.adaptation.observationsToStableShiftPerformance)),
      baselineRecoverySuccessRate: sequentialRuns.filter(run => run.recovery.observationsToBaselineRecovery !== null).length / sequentialRuns.length,
      meanBaselineRecoveryObservations: meanOrNull(sequentialRuns.filter(run => run.recovery.observationsToBaselineRecovery !== null).map(run => run.recovery.observationsToBaselineRecovery)),
      evidenceTraceConsistent: sequentialRuns.every(run => run.evidenceTraceConsistent),
      runs: sequentialRuns
    }
  };
}
