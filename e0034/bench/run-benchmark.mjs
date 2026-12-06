import { runRepeatedEpisode } from "../src/repeated-learning.mjs";

const seeds = Array.from({ length: 200 }, (_, i) => 34001 + i);
const started = performance.now();
const stationary = seeds.map(seed => runRepeatedEpisode({ seed, noiseStd: 2.5, decay: 0.9 }));
const shifted = seeds.map(seed => runRepeatedEpisode({ seed, noiseStd: 2.5, decay: 0.9, shift: true }));
const mean = xs => xs.reduce((sum, x) => sum + x, 0) / xs.length;
const paired = (rows, a, b) => {
  const diffs = rows.map(row => row[a] - row[b]);
  const m = mean(diffs), variance = mean(diffs.map(x => (x - m) ** 2));
  const se = Math.sqrt(variance / diffs.length);
  return { meanDifference: m, ci95: { lower: m - 1.96 * se, upper: m + 1.96 * se } };
};
const accuracy = (rows, key, expectedKey) =>
  mean(rows.map(row => Number(row.checkpointSelections[key] === row[expectedKey])));
const stationaryAtOne = accuracy(stationary, "1", "initialHypothesis");
const stationaryAtTwenty = accuracy(stationary, "20", "initialHypothesis");
const shiftAtTwenty = mean(shifted.map(row => Number(row.checkpointSelections["120"] === row.finalHypothesis)));
const noForgetAtTwenty = mean(shifted.map(row => Number(row.noForgettingCheckpoints["120"] === row.finalHypothesis)));
const stationAccuracyPairs = stationary.map(row => ({
  learnedAt20: Number(row.checkpointSelections["20"] === row.initialHypothesis),
  learnedAt1: Number(row.checkpointSelections["1"] === row.initialHypothesis)
}));
const shiftAccuracyPairs = shifted.map(row => ({
  learnedAt20AfterShift: Number(row.checkpointSelections["120"] === row.finalHypothesis),
  noForgettingAt20AfterShift: Number(row.noForgettingCheckpoints["120"] === row.finalHypothesis)
}));
const summary = {
  stationary: {
    episodes: stationary.length,
    accuracyAfter1Observation: stationaryAtOne,
    accuracyAfter20Observations: stationaryAtTwenty,
    accuracyGain20Vs1: stationaryAtTwenty - stationaryAtOne,
    pairedAccuracyGain20Vs1: paired(stationAccuracyPairs, "learnedAt20", "learnedAt1"),
    learnerMse: mean(stationary.map(x => x.learnerMse)),
    noMemoryMse: mean(stationary.map(x => x.noMemoryMse)),
    relativeImprovement: 1 - mean(stationary.map(x => x.learnerMse)) / mean(stationary.map(x => x.noMemoryMse)),
    pairedLearnerMinusNoMemory: paired(stationary, "learnerMse", "noMemoryMse"),
    correctFinalHypothesisRate: mean(stationary.map(x => Number(x.finalPreferredHypothesis === x.finalHypothesis)))
  },
  shifted: {
    episodes: shifted.length,
    accuracyAfter20PostShiftObservations: shiftAtTwenty,
    noForgettingAccuracyAfter20PostShiftObservations: noForgetAtTwenty,
    pairedAccuracyGainVsNoForgetting: paired(shiftAccuracyPairs, "learnedAt20AfterShift", "noForgettingAt20AfterShift"),
    learnerMse: mean(shifted.map(x => x.learnerMse)),
    noMemoryMse: mean(shifted.map(x => x.noMemoryMse)),
    noForgettingMse: mean(shifted.map(x => x.noForgettingMse)),
    relativeImprovementVsNoMemory: 1 - mean(shifted.map(x => x.learnerMse)) / mean(shifted.map(x => x.noMemoryMse)),
    relativeImprovementVsNoForgetting: 1 - mean(shifted.map(x => x.learnerMse)) / mean(shifted.map(x => x.noForgettingMse)),
    pairedLearnerMinusNoMemory: paired(shifted, "learnerMse", "noMemoryMse"),
    pairedLearnerMinusNoForgetting: paired(shifted, "learnerMse", "noForgettingMse"),
    correctFinalHypothesisRate: mean(shifted.map(x => Number(x.finalPreferredHypothesis === x.finalHypothesis)))
  },
  elapsedMs: performance.now() - started,
  peakRssBytes: process.memoryUsage().rss,
  heapUsedBytes: process.memoryUsage().heapUsed
};
const acceptance = {
  stationaryAccuracyAfter20AtLeast80Percent: summary.stationary.accuracyAfter20Observations >= 0.8,
  stationaryGainOverOneObservationAtLeast25Points: summary.stationary.accuracyGain20Vs1 >= 0.25,
  stationaryGainConfidenceIntervalAboveZero: summary.stationary.pairedAccuracyGain20Vs1.ci95.lower > 0,
  postShiftAccuracyAfter20AtLeast80Percent: summary.shifted.accuracyAfter20PostShiftObservations >= 0.8,
  postShiftGainOverNoForgettingAtLeast25Points:
    summary.shifted.accuracyAfter20PostShiftObservations - summary.shifted.noForgettingAccuracyAfter20PostShiftObservations >= 0.25,
  postShiftGainConfidenceIntervalAboveZero: summary.shifted.pairedAccuracyGainVsNoForgetting.ci95.lower > 0,
  heldOutMseImprovesOverNoMemory:
    summary.stationary.relativeImprovement >= 0.2 && summary.shifted.relativeImprovementVsNoMemory >= 0.2,
  allEpisodesCompleted: summary.stationary.episodes === 200 && summary.shifted.episodes === 200
};
acceptance.passed = Object.values(acceptance).every(Boolean);
const report = {
  experiment: "E003.4 learning from repeated experiments",
  preregistration: {
    seeds: [34001, 34200], episodesPerCondition: 200, observationsPerEpisode: 200,
    noiseStd: 2.5, decay: 0.9, shiftAfterObservation: 100,
    hypotheses: ["y=x", "y=-x", "y=x^2", "y=0"],
    xSequence: [-2, -1, 1, 2],
    primaryMetric: "model identification accuracy after a defined number of observations; held-out prediction MSE is secondary",
    controls: ["uniform no-memory ensemble", "cumulative no-forgetting learner"],
    checkpoints: [1, 20, 40, 100, 120, 140, 200]
  },
  summary, acceptance,
  perSeed: {
    stationary: stationary.map(({ seed, initialHypothesis, learnerMse, noMemoryMse, checkpointSelections }) =>
      ({ seed, initialHypothesis, learnerMse, noMemoryMse, checkpointSelections })),
    shifted: shifted.map(({ seed, initialHypothesis, finalHypothesis, learnerMse, noMemoryMse, noForgettingMse, checkpointSelections, noForgettingCheckpoints }) =>
      ({ seed, initialHypothesis, finalHypothesis, learnerMse, noMemoryMse, noForgettingMse, checkpointSelections, noForgettingCheckpoints }))
  }
};
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
if (!acceptance.passed) process.exitCode = 1;
