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
  return { precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0, predictedPositivePairs: predicted, actualPositivePairs: actual, truePositivePairs: correct };
}

function exactSignatureAssignments(snapshots) {
  const assignments = {};
  for (const snapshot of snapshots) for (const entity of snapshot.entities) {
    assignments[entity.id] = `signature:${Object.keys(entity.features).sort().join("|")}`;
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
  for (let observation = 0; observation < trainObservations; observation += 1) {
    const world = generateWorld({ seed, observation, entitiesPerFamily });
    learner.observe(world.snapshot);
  }
  const familyCountAfterTraining = learner.summary().families.length;
  let finalResult;
  const assignments = {};
  for (let offset = 0; offset < heldOutObservations; offset += 1) {
    const world = generateWorld({ seed: heldOutSeed, observation: offset, entitiesPerFamily, vocabularyEpoch: heldOutVocabularyEpoch });
    heldSnapshots.push(world.snapshot);
    Object.assign(heldTruth.latentById, world.evaluatorTruth.latentById);
    heldTruth.relationKinds.push(...world.evaluatorTruth.relationKinds);
    finalResult = learner.observe(world.snapshot);
    Object.assign(assignments, finalResult.assignments);
  }
  const learnerMetrics = pairCounts(assignments, heldTruth.latentById);
  const exactMetrics = pairCounts(exactSignatureAssignments(heldSnapshots), heldTruth.latentById);
  const identityMetrics = pairCounts(identityAssignments(heldSnapshots), heldTruth.latentById);
  const relation = relationMetrics(finalResult?.relationPatterns ?? [], assignments, heldTruth);
  return {
    protocol: { seed, heldOutSeed, trainObservations, heldOutObservations, entitiesPerFamily, heldOutVocabularyEpoch, learnerReceivedLatentTruth: false, disjointEntityIdentities: true, disjointWorldSeeds: seed !== heldOutSeed },
    metrics: { learner: learnerMetrics, exactSignatureBaseline: exactMetrics, identityMemorisationBaseline: identityMetrics, learnerRelationPatterns: relation },
    familyCountAfterTraining,
    familyCountAfterHeldOut: learner.summary().families.length,
    newFamiliesDuringHeldOut: learner.summary().families.length - familyCountAfterTraining,
    learnerSummary: learner.summary(),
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
      exactSignatureBaselineF1: mean(runs.map(run => run.metrics.exactSignatureBaseline.f1)),
      identityBaselineF1: mean(runs.map(run => run.metrics.identityMemorisationBaseline.f1)),
      learnerRelationF1: mean(runs.map(run => run.metrics.learnerRelationPatterns.f1))
    },
    runs
  };
}
