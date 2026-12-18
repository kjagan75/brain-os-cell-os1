import { OpenWorldLearner } from "./open-world-learner.mjs";
import { generateWorld } from "./world-generator.mjs";

function pairCounts(assignments, truth) {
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
  return { precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0, predictedPositivePairs: predicted, actualPositivePairs: actual, truePositivePairs: correct, falseMergePairs: predicted - correct, falseSplitPairs: actual - correct };
}

function exactSignatureAssignments(snapshots) {
  const assignments = {};
  for (const snapshot of snapshots) for (const entity of snapshot.entities) {
    assignments[entity.id] = `signature:${Object.keys(entity.features).sort().join("|")}`;
  }
  return assignments;
}

function keyValueAssignments(snapshots) {
  const assignments = {};
  for (const snapshot of snapshots) for (const entity of snapshot.entities) {
    const signature = Object.entries(entity.features).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => [key, value]);
    assignments[entity.id] = 'key-value:' + JSON.stringify(signature);
  }
  return assignments;
}

function graphRoleAssignments(snapshots) {
  const assignments = {};
  for (const snapshot of snapshots) {
    const roles = new Map(snapshot.entities.map(entity => [entity.id, { in: 0, out: 0 }]));
    for (const edge of snapshot.relations) { roles.get(edge.source).out += 1; roles.get(edge.target).in += 1; }
    for (const [id, role] of roles) assignments[id] = 'role:' + role.in + ':' + role.out;
  }
  return assignments;
}

function structuralSignatureAssignments(snapshots) {
  const roles = graphRoleAssignments(snapshots), features = keyValueAssignments(snapshots), assignments = {};
  for (const id of Object.keys(features)) assignments[id] = features[id] + '|' + roles[id];
  return assignments;
}

function nearestNeighbourAssignments(snapshots) {
  const representatives = [], assignments = {};
  const jaccard = (left, right) => { const a = new Set(left), b = new Set(right); let n = 0; for (const x of a) if (b.has(x)) n += 1; return a.size + b.size - n ? n / (a.size + b.size - n) : 1; };
  for (const snapshot of snapshots) for (const entity of snapshot.entities) {
    const tokens = Object.entries(entity.features).map(([key, value]) => key + '=' + JSON.stringify(value));
    let best = null, score = -1;
    for (const representative of representatives) { const candidate = jaccard(tokens, representative.tokens); if (candidate > score) { best = representative; score = candidate; } }
    if (!best || score < 0.5) { best = { id: 'nearest-' + representatives.length, tokens }; representatives.push(best); }
    assignments[entity.id] = best.id;
  }
  return assignments;
}

function hashText(value) {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

function shuffledFeatureAssignments(snapshots) {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  const assignments = {};
  for (const snapshot of snapshots) {
    const featureMaps = snapshot.entities.map(entity => entity.features);
    for (let index = featureMaps.length - 1; index > 0; index -= 1) {
      const swapIndex = hashText(snapshot.observationId + ':' + index) % (index + 1);
      [featureMaps[index], featureMaps[swapIndex]] = [featureMaps[swapIndex], featureMaps[index]];
    }
    const entities = snapshot.entities.map((entity, index) => ({ ...entity, features: featureMaps[index] }));
    const result = learner.observe({ ...snapshot, observationId: snapshot.observationId + '-shuffled-features', entities });
    Object.assign(assignments, result.assignments);
  }
  return assignments;
}
function shuffledLabelAssignments(snapshots) {
  const assignments = {};
  for (const snapshot of snapshots) for (const entity of snapshot.entities) {
    let hash = 2166136261; for (const char of entity.id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    assignments[entity.id] = 'shuffled-' + ((hash >>> 0) % 3);
  }
  return assignments;
}
function identityAssignments(snapshots) {
  const assignments = {};
  for (const snapshot of snapshots) for (const entity of snapshot.entities) assignments[entity.id] = `identity:${entity.id}`;
  return assignments;
}

function relationMetrics(patterns, assignments, truth) {
  const familyTruth = new Map(), familyCounts = new Map();
  for (const [id, familyId] of Object.entries(assignments)) {
    const latent = truth.latentById[id];
    if (!latent) continue;
    const counts = familyCounts.get(familyId) ?? new Map();
    counts.set(latent, (counts.get(latent) ?? 0) + 1);
    familyCounts.set(familyId, counts);
  }
  for (const [familyId, counts] of familyCounts) {
    familyTruth.set(familyId, [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]);
  }
  const expected = new Set(truth.relationKinds.map(item => item.kind));
  const predicted = new Set(patterns.map(item => {
    const source = familyTruth.get(item.sourceFamily), target = familyTruth.get(item.targetFamily);
    return source && target ? `${source}-to-${target}` : null;
  }).filter(Boolean));
  const correct = [...predicted].filter(item => expected.has(item)).length;
  const precision = predicted.size ? correct / predicted.size : 0;
  const recall = expected.size ? correct / expected.size : 0;
  return { precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0, predictedPatterns: predicted.size, expectedPatterns: expected.size, truePositivePatterns: correct };
}

export function evaluateHeldOut({ seed = 41, trainObservations = 4, heldOutObservations = 2, entitiesPerFamily = 3, heldOutVocabularyEpoch = 0, heldOutSeed = seed + 100003 } = {}) {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  const heldSnapshots = [], heldTruth = { latentById: {}, relationKinds: [] };
  const trainingFeatureTokens = new Set(), familyCountTrace = [], trainingFamilyCounts = new Map();
  for (let observation = 0; observation < trainObservations; observation += 1) {
    const world = generateWorld({ seed, observation, entitiesPerFamily, featurePermutationSeed: seed });
    for (const entity of world.snapshot.entities) for (const key of Object.keys(entity.features)) trainingFeatureTokens.add(key);
    const trainingResult = learner.observe(world.snapshot);
    for (const [entityId, familyId] of Object.entries(trainingResult.assignments)) {
      const latent = world.evaluatorTruth.latentById[entityId];
      const counts = trainingFamilyCounts.get(familyId) ?? new Map();
      counts.set(latent, (counts.get(latent) ?? 0) + 1);
      trainingFamilyCounts.set(familyId, counts);
    }
    familyCountTrace.push({ phase: 'training', observation: world.snapshot.observationId, familyCount: learner.summary().families.length });
  }
  const familyCountAfterTraining = learner.summary().families.length;
  const trainingFamilyTruth = new Map([...trainingFamilyCounts].map(([familyId, counts]) => [familyId, [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]]));
  let finalResult;
  const assignments = {}, assignmentDiagnostics = {};
  for (let offset = 0; offset < heldOutObservations; offset += 1) {
    const world = generateWorld({ seed: heldOutSeed, observation: offset, entitiesPerFamily, vocabularyEpoch: heldOutVocabularyEpoch, featurePermutationSeed: seed });
    heldSnapshots.push(world.snapshot);
    Object.assign(heldTruth.latentById, world.evaluatorTruth.latentById);
    heldTruth.relationKinds.push(...world.evaluatorTruth.relationKinds);
    finalResult = learner.observe(world.snapshot);
    Object.assign(assignments, finalResult.assignments);
    Object.assign(assignmentDiagnostics, finalResult.assignmentDiagnostics);
    familyCountTrace.push({ phase: 'held-out', observation: world.snapshot.observationId, familyCount: finalResult.families.length });
  }
  const learnerMetrics = pairCounts(assignments, heldTruth.latentById);
  const exactMetrics = pairCounts(exactSignatureAssignments(heldSnapshots), heldTruth.latentById);
  const keyValueMetrics = pairCounts(keyValueAssignments(heldSnapshots), heldTruth.latentById);
  const graphRoleMetrics = pairCounts(graphRoleAssignments(heldSnapshots), heldTruth.latentById);
  const nearestMetrics = pairCounts(nearestNeighbourAssignments(heldSnapshots), heldTruth.latentById);
  const combinedMetrics = pairCounts(structuralSignatureAssignments(heldSnapshots), heldTruth.latentById);
  const shuffledMetrics = pairCounts(shuffledLabelAssignments(heldSnapshots), heldTruth.latentById);
  const shuffledFeatureMetrics = pairCounts(shuffledFeatureAssignments(heldSnapshots), heldTruth.latentById);
  const identityMetrics = pairCounts(identityAssignments(heldSnapshots), heldTruth.latentById);
  const heldOutObservationIds = new Set(heldSnapshots.map(snapshot => snapshot.observationId));
  const heldOutPatterns = (finalResult?.relationPatterns ?? []).filter(pattern => pattern.observationRefs.some(id => heldOutObservationIds.has(id)));
  const relation = relationMetrics(heldOutPatterns, assignments, heldTruth);
  const heldOutFeatureTokens = new Set(heldSnapshots.flatMap(snapshot => snapshot.entities.flatMap(entity => Object.keys(entity.features))));
  const novelHeldOutTokens = [...heldOutFeatureTokens].filter(key => !trainingFeatureTokens.has(key));
  const detectedNovelTokens = new Set(learner.summary().novelty.filter(item => item.kind === 'new-feature-token').map(item => item.token));
  const detectedNovelCount = novelHeldOutTokens.filter(key => detectedNovelTokens.has(key)).length;
  const summary = learner.summary();
  const heldOutIds = Object.keys(heldTruth.latentById);
  const isUnknownHeldOutAssignment = id => assignmentDiagnostics[id]?.abstainedFromExistingFamilies || !trainingFamilyTruth.has(assignments[id]);
  const abstainedCount = heldOutIds.filter(isUnknownHeldOutAssignment).length;
  const scoredAssignments = heldOutIds.filter(id => !isUnknownHeldOutAssignment(id));
  const heldOutEntitiesInNewFamilies = heldOutIds.filter(id => !trainingFamilyTruth.has(assignments[id])).length;
  const scoredOutcomes = scoredAssignments.map(id => ({
    confidence: assignmentDiagnostics[id].similarityConfidence,
    correct: trainingFamilyTruth.get(assignments[id]) === heldTruth.latentById[id] ? 1 : 0
  }));
  const calibrationBins = Array.from({ length: 5 }, (_, index) => {
    const lower = index / 5, upper = (index + 1) / 5;
    const members = scoredOutcomes.filter(item => item.confidence >= lower && (index === 4 ? item.confidence <= upper : item.confidence < upper));
    return { lower, upper, count: members.length, meanConfidence: members.length ? members.reduce((n, item) => n + item.confidence, 0) / members.length : null, accuracy: members.length ? members.reduce((n, item) => n + item.correct, 0) / members.length : null };
  });
  const expectedCalibrationError = scoredOutcomes.length ? calibrationBins.reduce((n, bin) => n + (bin.count / scoredOutcomes.length) * Math.abs(bin.meanConfidence - bin.accuracy), 0) : null;
  const brierScore = scoredOutcomes.length ? scoredOutcomes.reduce((n, item) => n + (item.confidence - item.correct) ** 2, 0) / scoredOutcomes.length : null;
  const evidenceTrace = {
    familyHypotheses: summary.families.length,
    familyObservationReferences: summary.families.reduce((n, family) => n + family.observationRefs.length, 0),
    familySupportReferencesConsistent: summary.families.every(family => family.support === family.observationRefs.length),
    relationObservationReferences: summary.relationPatterns.reduce((n, pattern) => n + pattern.observationRefs.length, 0),
    relationSupportReferencesConsistent: summary.relationPatterns.every(pattern => pattern.support === pattern.observationRefs.length)
  };
  return {
    protocol: { seed, heldOutSeed, trainObservations, heldOutObservations, entitiesPerFamily, heldOutVocabularyEpoch, learnerReceivedLatentTruth: false, disjointEntityIdentities: true, disjointWorldSeeds: seed !== heldOutSeed },
    metrics: { learner: learnerMetrics, featureKeyOnlyBaseline: exactMetrics, exactSignatureBaseline: exactMetrics, keyValueBaseline: keyValueMetrics, graphRoleOnlyBaseline: graphRoleMetrics, nearestNeighbourBaseline: nearestMetrics, combinedStructuralBaseline: combinedMetrics, shuffledLabelBaseline: shuffledMetrics, shuffledFeatureControl: shuffledFeatureMetrics, identityMemorisationBaseline: identityMetrics, learnerRelationPatterns: relation },
    familyCountAfterTraining,
    familyCountAfterHeldOut: summary.families.length,
    newFamiliesDuringHeldOut: summary.families.length - familyCountAfterTraining,
    diagnostics: {
      familyCountTrace,
      discoveryCostObservations: familyCountTrace.findIndex(item => item.familyCount >= 3) + 1 || null,
      heldOutNovelFeatureTokenCount: novelHeldOutTokens.length,
      detectedHeldOutNovelFeatureTokenCount: detectedNovelCount,
      noveltyRecall: novelHeldOutTokens.length ? detectedNovelCount / novelHeldOutTokens.length : null,
      evidenceTrace,
      abstentionCalibration: { totalHeldOutEntities: heldOutIds.length, abstainedEntities: abstainedCount, abstentionRate: heldOutIds.length ? abstainedCount / heldOutIds.length : 0, assignedEntities: scoredOutcomes.length, heldOutEntitiesInNewFamilies, selectiveAccuracy: scoredOutcomes.length ? scoredOutcomes.reduce((n, item) => n + item.correct, 0) / scoredOutcomes.length : null, brierScore, expectedCalibrationError, bins: calibrationBins, confidenceInterpretation: 'Similarity score is a diagnostic confidence proxy, not a probability; calibration statistics are descriptive and require external calibration before probabilistic use.' }
    },
    learnerSummary: summary,
    heldOutEntityCount: Object.keys(heldTruth.latentById).length
  };
}

export function evaluateSeedSuite({ seeds = [11, 23, 41, 59, 73] } = {}) {
  if (!Array.isArray(seeds) || seeds.length === 0 || seeds.some(seed => !Number.isInteger(seed))) {
    throw new TypeError("seeds must be a non-empty array of integers");
  }
  const runs = seeds.map(seed => evaluateHeldOut({ seed }));
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    seeds: [...seeds],
    runCount: runs.length,
    aggregate: {
      learnerFamilyF1: mean(runs.map(run => run.metrics.learner.f1)),
      featureKeyOnlyBaselineF1: mean(runs.map(run => run.metrics.featureKeyOnlyBaseline.f1)),
      keyValueBaselineF1: mean(runs.map(run => run.metrics.keyValueBaseline.f1)),
      graphRoleOnlyBaselineF1: mean(runs.map(run => run.metrics.graphRoleOnlyBaseline.f1)),
      nearestNeighbourBaselineF1: mean(runs.map(run => run.metrics.nearestNeighbourBaseline.f1)),
      combinedStructuralBaselineF1: mean(runs.map(run => run.metrics.combinedStructuralBaseline.f1)),
      shuffledLabelBaselineF1: mean(runs.map(run => run.metrics.shuffledLabelBaseline.f1)),
      shuffledFeatureControlF1: mean(runs.map(run => run.metrics.shuffledFeatureControl.f1)),
      exactSignatureBaselineF1: mean(runs.map(run => run.metrics.exactSignatureBaseline.f1)),
      identityBaselineF1: mean(runs.map(run => run.metrics.identityMemorisationBaseline.f1)),
      learnerRelationF1: mean(runs.map(run => run.metrics.learnerRelationPatterns.f1))
    },
    runs
  };
}
