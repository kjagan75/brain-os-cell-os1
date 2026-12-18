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
    const signature = Object.keys(entity.features).sort().join("|");
    assignments[entity.id] = `signature:${signature}`;
  }
  return assignments;
}

function identityAssignments(snapshots) {
  const assignments = {};
  for (const snapshot of snapshots) for (const entity of snapshot.entities) assignments[entity.id] = `identity:${entity.id}`;
  return assignments;
}

export function evaluateHeldOut({ seed = 41, trainObservations = 4, heldOutObservations = 2, entitiesPerFamily = 3 } = {}) {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  const heldSnapshots = [], heldTruth = {};
  for (let observation = 0; observation < trainObservations; observation += 1) {
    const world = generateWorld({ seed, observation, entitiesPerFamily });
    learner.observe(world.snapshot);
  }
  for (let offset = 0; offset < heldOutObservations; offset += 1) {
    const world = generateWorld({ seed, observation: trainObservations + offset, entitiesPerFamily });
    heldSnapshots.push(world.snapshot);
    Object.assign(heldTruth, world.evaluatorTruth.latentById);
  }
  const assignments = {};
  for (const snapshot of heldSnapshots) Object.assign(assignments, learner.observe(snapshot).assignments);
  const learnerMetrics = pairCounts(assignments, heldTruth);
  const exactMetrics = pairCounts(exactSignatureAssignments(heldSnapshots), heldTruth);
  const identityMetrics = pairCounts(identityAssignments(heldSnapshots), heldTruth);
  return {
    protocol: { seed, trainObservations, heldOutObservations, entitiesPerFamily, learnerReceivedLatentTruth: false, disjointEntityIdentities: true },
    metrics: { learner: learnerMetrics, exactSignatureBaseline: exactMetrics, identityMemorisationBaseline: identityMetrics },
    learnerSummary: learner.summary(),
    heldOutEntityCount: Object.keys(heldTruth).length
  };
}
