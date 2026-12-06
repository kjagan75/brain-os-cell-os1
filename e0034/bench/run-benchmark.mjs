import { runRepeatedEpisode } from "../src/repeated-learning.mjs";

const seeds = Array.from({ length: 200 }, (_, i) => 34001 + i);
const started = performance.now();
const stationary = seeds.map(seed => runRepeatedEpisode({ seed, noiseStd: 0.2, decay: 0.9 }));
const shifted = seeds.map(seed => runRepeatedEpisode({ seed, noiseStd: 0.2, decay: 0.9, shift: true }));
const mean = xs => xs.reduce((sum, x) => sum + x, 0) / xs.length;
const paired = (rows, a, b) => {
  const diffs = rows.map(row => row[a] - row[b]);
  const m = mean(diffs);
  const variance = mean(diffs.map(x => (x - m) ** 2));
  const se = Math.sqrt(variance / diffs.length);
  return { meanDifference: m, ci95: { lower: m - 1.96 * se, upper: m + 1.96 * se } };
};
const summary = {
  stationary: {
    episodes: stationary.length,
    learnerMse: mean(stationary.map(x => x.learnerMse)),
    noMemoryMse: mean(stationary.map(x => x.noMemoryMse)),
    relativeImprovement: 1 - mean(stationary.map(x => x.learnerMse)) / mean(stationary.map(x => x.noMemoryMse)),
    pairedLearnerMinusNoMemory: paired(stationary, "learnerMse", "noMemoryMse"),
    correctFinalHypothesisRate: mean(stationary.map(x => Number(x.finalPreferredHypothesis === x.finalHypothesis)))
  },
  shifted: {
    episodes: shifted.length,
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
  stationaryImprovementAtLeast20Percent: summary.stationary.relativeImprovement >= 0.2,
  shiftImprovementAtLeast20Percent: summary.shifted.relativeImprovementVsNoMemory >= 0.2,
  shiftImprovementOverNoForgettingAtLeast10Percent: summary.shifted.relativeImprovementVsNoForgetting >= 0.1,
  allEpisodesCompleted: summary.stationary.episodes === 200 && summary.shifted.episodes === 200,
  confidenceIntervalsBelowZero:
    summary.stationary.pairedLearnerMinusNoMemory.ci95.upper < 0 &&
    summary.shifted.pairedLearnerMinusNoMemory.ci95.upper < 0 &&
    summary.shifted.pairedLearnerMinusNoForgetting.ci95.upper < 0
};
acceptance.passed = Object.values(acceptance).every(Boolean);
const report = {
  experiment: "E003.4 learning from repeated experiments",
  preregistration: {
    seeds: [34001, 34200], episodesPerCondition: 200, observationsPerEpisode: 200,
    noiseStd: 0.2, decay: 0.9, shiftAfterObservation: 100,
    hypotheses: ["y=x", "y=-x", "y=x^2", "y=0"],
    xSequence: [-2, -1, 1, 2],
    primaryMetric: "held-out prediction mean squared error",
    controls: ["uniform no-memory ensemble", "cumulative no-forgetting learner"]
  },
  summary, acceptance,
  perSeed: {
    stationary: stationary.map(({ seed, initialHypothesis, learnerMse, noMemoryMse, finalPreferredHypothesis, finalHypothesis }) =>
      ({ seed, initialHypothesis, learnerMse, noMemoryMse, finalPreferredHypothesis, finalHypothesis })),
    shifted: shifted.map(({ seed, initialHypothesis, finalHypothesis, learnerMse, noMemoryMse, noForgettingMse, finalPreferredHypothesis }) =>
      ({ seed, initialHypothesis, finalHypothesis, learnerMse, noMemoryMse, noForgettingMse, finalPreferredHypothesis }))
  }
};
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
if (!acceptance.passed) process.exitCode = 1;
