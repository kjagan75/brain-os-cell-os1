import { runValidationEpisode } from "../src/validation.mjs";

const seeds = Array.from({ length: 400 }, (_, i) => 35001 + i);
const started = performance.now();
const stationary = seeds.map(seed => runValidationEpisode({ seed, noiseStd: 0.8 }));
const shifted = seeds.map(seed => runValidationEpisode({ seed, noiseStd: 0.8, shift: true }));
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const pairedCI = (rows, a, b) => {
  const differences = rows.map(row => row[a] - row[b]);
  const m = mean(differences);
  const variance = mean(differences.map(value => (value - m) ** 2));
  const se = Math.sqrt(variance / differences.length);
  return { meanDifference: m, ci95: { lower: m - 1.96 * se, upper: m + 1.96 * se } };
};
const stationaryAccuracy = mean(stationary.map(row => Number(row.stationaryCheckpoint.agent === row.initialModel)));
const stationaryOneObservation = mean(stationary.map(row => Number(row.trace[0].selected === row.initialModel)));
const shiftAccuracy = mean(shifted.map(row => Number(row.shiftCheckpoint.agent === row.targetModel)));
const shiftNoForgettingAccuracy = mean(shifted.map(row => Number(row.shiftCheckpoint.noForgetting === row.targetModel)));
const report = {
  experiment: "E003.5 independent learning validation",
  preregistration: {
    seeds: [35001, 35400], episodesPerCondition: 400, observationsPerEpisode: 100,
    shiftAfterObservation: 60, noiseStd: 0.8, decay: 0.85, expansionThreshold: 1.5,
    candidateInputs: [-2, -1, 1, 2],
    hypothesisGrammar: ["y=x", "y=-x", "y=x^2", "y=0", "y=0.5x+1", "y=-0.5x-1", "y=0.5x^3", "y=|x|-0.5"],
    initialActiveHypotheses: ["y=x", "y=-x"],
    controls: ["closed-set cumulative learner", "full-grammar cumulative no-forgetting learner"]
  },
  summary: {
    stationary: {
      episodes: stationary.length,
      accuracyAfterOneObservation: stationaryOneObservation,
      accuracyAfter20Observations: stationaryAccuracy,
      gain20VsOne: stationaryAccuracy - stationaryOneObservation,
      pairedGainCI: pairedCI(stationary.map(row => ({
        a: Number(row.stationaryCheckpoint.agent === row.initialModel),
        b: Number(row.trace[0].selected === row.initialModel)
      })), "a", "b"),
      expansionRate: mean(stationary.map(row => Number(row.expanded))),
      finalHeldOutMse: mean(stationary.map(row => row.agentMse)),
      closedSetAccuracy: mean(stationary.map(row => row.closedSetCorrect)),
      closedSetMse: mean(stationary.map(row => row.closedSetMse))
    },
    shifted: {
      episodes: shifted.length,
      accuracyAfter20PostShiftObservations: shiftAccuracy,
      noForgettingAccuracyAfter20PostShiftObservations: shiftNoForgettingAccuracy,
      pairedGainVsNoForgettingCI: pairedCI(shifted.map(row => ({
        a: Number(row.shiftCheckpoint.agent === row.targetModel),
        b: Number(row.shiftCheckpoint.noForgetting === row.targetModel)
      })), "a", "b"),
      finalAccuracy: mean(shifted.map(row => row.agentCorrect)),
      noForgettingFinalAccuracy: mean(shifted.map(row => row.noForgettingCorrect)),
      finalHeldOutMse: mean(shifted.map(row => row.agentMse)),
      noForgettingMse: mean(shifted.map(row => row.noForgettingMse)),
      closedSetMse: mean(shifted.map(row => row.closedSetMse))
    },
    elapsedMs: performance.now() - started,
    peakRssBytes: process.memoryUsage().rss,
    heapUsedBytes: process.memoryUsage().heapUsed
  },
  perSeed: {
    stationary: stationary.map(({ seed, initialModel, stationaryCheckpoint, expanded, agentMse, closedSetMse }) =>
      ({ seed, initialModel, stationaryCheckpoint, expanded, agentMse, closedSetMse })),
    shifted: shifted.map(({ seed, initialModel, targetModel, shiftCheckpoint, expanded, agentMse, noForgettingMse }) =>
      ({ seed, initialModel, targetModel, shiftCheckpoint, expanded, agentMse, noForgettingMse }))
  }
};
const s = report.summary;
const acceptance = {
  stationaryAccuracyAtLeast90Percent: s.stationary.accuracyAfter20Observations >= 0.9,
  stationaryGainConfidenceIntervalAboveZero: s.stationary.pairedGainCI.ci95.lower > 0,
  postShiftAccuracyAtLeast90Percent: s.shifted.accuracyAfter20PostShiftObservations >= 0.9,
  postShiftGainConfidenceIntervalAboveZero: s.shifted.pairedGainVsNoForgettingCI.ci95.lower > 0,
  stationaryExpansionRateAtLeast70Percent: s.stationary.expansionRate >= 0.7,
  stationaryHeldOutMseBelow010: s.stationary.finalHeldOutMse < 0.1,
  shiftedHeldOutMseBelow010: s.shifted.finalHeldOutMse < 0.1,
  allEpisodesCompleted: s.stationary.episodes === 400 && s.shifted.episodes === 400
};
acceptance.passed = Object.values(acceptance).every(Boolean);
report.acceptance = acceptance;
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
if (!acceptance.passed) process.exitCode = 1;
