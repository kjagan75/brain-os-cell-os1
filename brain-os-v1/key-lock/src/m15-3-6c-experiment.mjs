import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ACTIONS, KeyLockEnvironment } from './key-lock.mjs';
import {
  DEFAULT_PRIOR_ALPHA, DirichletTransitionEstimator,
  transitionOutcomeKey
} from './m15-3-6-transition-confidence.mjs';
import {
  M1536B_DEFAULT_THRESHOLDS, M1536B_SEED_PARTITIONS,
  evaluateTransitionCalibration, wilsonInterval, assertDisjointSeedPartitions
} from './m15-3-6b-calibration.mjs';

const MAX_STEPS = 180;
const NUMERIC_FLOOR = 1e-12;

function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function collectEpisode({ seed, mechanism, estimator = null, collectRecords = false }) {
  const environment = new KeyLockEnvironment({ seed, mechanism });
  const random = seededRandom(seed ^ (mechanism === 'conveyor' ? 0x85ebca6b : 0x9e3779b9));
  const records = [];
  let unexpected = 0;

  while (!environment.done && environment.steps < MAX_STEPS) {
    const observation = environment.observe();
    const action = ACTIONS[Math.floor(random() * ACTIONS.length)];
    const result = environment.step(action);
    const context = {
      targetTile: result.target,
      hasKey: observation.hasKey,
      action
    };
    const outcome = {
      deltaX: result.deltaX,
      deltaY: result.deltaY,
      nextHasKey: result.observation.hasKey
    };

    if (estimator && !collectRecords) {
      const learned = estimator.observe({ ...context, ...outcome });
      if (learned.unexpected) unexpected++;
    }

    if (collectRecords && estimator) {
      const estimate = estimator.estimate(context);
      const counts = estimator.getContextCounts(context);
      const probabilities = Object.fromEntries(estimate.outcomeProbabilities.map(item => [item.key, item.probability]));
      const observedExactKey = transitionOutcomeKey(outcome);
      const observedOutcome = Object.hasOwn(probabilities, observedExactKey) ? observedExactKey : '__OTHER__';
      const totalSupport = Object.values(counts).reduce((sum, count) => sum + count, 0);
      const winnerCount = counts[estimate.winnerKey] ?? 0;
      const frequency = Object.fromEntries(Object.keys(probabilities).map(key => [
        key, totalSupport
          ? Math.max(NUMERIC_FLOOR, (counts[key] ?? 0) / totalSupport)
          : 1 / Object.keys(probabilities).length
      ]));
      const frequencyTotal = Object.values(frequency).reduce((sum, value) => sum + value, 0);
      for (const key of Object.keys(frequency)) frequency[key] /= frequencyTotal;

      const wilsonLower = totalSupport
        ? wilsonInterval(winnerCount, totalSupport, { sided: 'one-lower' }).lower
        : 0;
      const accepted = estimate.canPredict &&
        estimate.predictiveProbability >= M1536B_DEFAULT_THRESHOLDS.predictiveProbability &&
        estimate.posteriorLower95 >= M1536B_DEFAULT_THRESHOLDS.posteriorLowerBound &&
        estimate.probabilityTrueOutcomeAtLeast95 >= M1536B_DEFAULT_THRESHOLDS.posteriorProbabilityAtLeast95;

      records.push({
        seed, mechanism, caseId: String(observation.step),
        observedOutcome,
        bayesian: probabilities,
        frequency,
        wilsonLower,
        accepted,
        ...(accepted ? {
          posteriorLower95: estimate.posteriorLower95,
          probabilityTrueOutcomeAtLeast95: estimate.probabilityTrueOutcomeAtLeast95
        } : {})
      });
    }
  }

  return { seed, mechanism, steps: environment.steps, success: environment.done, records, unexpected };
}

function trainEstimator() {
  const estimator = new DirichletTransitionEstimator({ priorAlpha: DEFAULT_PRIOR_ALPHA });
  const episodes = [];
  let unexpected = 0;
  for (const mechanism of ['standard', 'conveyor']) {
    for (const seed of M1536B_SEED_PARTITIONS.training) {
      const episode = collectEpisode({ seed, mechanism, estimator });
      unexpected += episode.unexpected;
      episodes.push({ seed, mechanism, steps: episode.steps, success: episode.success });
    }
  }
  return { estimator, episodes, unexpected };
}

export function runM1536CExperiment({ outputPath = resolve('artifacts/m15-3-6c-calibration-report.json') } = {}) {
  assertDisjointSeedPartitions();
  const training = trainEstimator();
  const records = [];
  const validationEpisodes = [];

  // Calibration only. The final-test partition is intentionally not read or run.
  for (const mechanism of ['standard', 'conveyor']) {
    for (const seed of M1536B_SEED_PARTITIONS.calibration) {
      const episode = collectEpisode({
        seed, mechanism, estimator: training.estimator, collectRecords: true
      });
      records.push(...episode.records);
      validationEpisodes.push({
        seed, mechanism, steps: episode.steps, success: episode.success,
        predictionCases: episode.records.length
      });
    }
  }

  const calibration = evaluateTransitionCalibration(records, { partition: 'calibration' });
  const report = {
    schema: 'm15-3-6c-independent-experiment-v1',
    milestone: 'M15.3.6C',
    environment: 'KeyLockEnvironment; standard and conveyor mechanisms; seeded random-action trajectories',
    estimator: {
      name: 'DirichletTransitionEstimator',
      priorAlpha: DEFAULT_PRIOR_ALPHA,
      frozenBeforeCalibration: true,
      contextsLearned: training.estimator.counts.size,
      trainingUnexpectedOutcomes: training.unexpected
    },
    design: {
      trainingSeeds: M1536B_SEED_PARTITIONS.training,
      calibrationSeeds: M1536B_SEED_PARTITIONS.calibration,
      finalTestSeedsReserved: M1536B_SEED_PARTITIONS.finalTest,
      mechanisms: ['standard', 'conveyor'],
      maxActionsPerEpisode: MAX_STEPS,
      trainingEpisodes: training.episodes.length,
      calibrationEpisodes: validationEpisodes.length,
      separateTrainingAndCalibrationSeeds: true,
      estimatorUpdatedDuringCalibration: false,
      finalTestExecuted: false,
      predictionUnit: 'one-step transition context/action outcome'
    },
    training: {
      episodes: training.episodes,
      successfulEpisodes: training.episodes.filter(item => item.success).length,
      totalTransitions: training.episodes.reduce((sum, item) => sum + item.steps, 0)
    },
    calibrationEpisodes: validationEpisodes,
    calibration,
    qualification: calibration.passed
      ? 'Calibration gates passed on the declared calibration partition only. Final untouched test remains required before any policy integration.'
      : 'Calibration gates did not all pass. Treat result as failed or inconclusive; do not tune against or inspect final-test outcomes. Final test remains reserved.',
    promotionAllowed: false,
    finalTestAccessed: false
  };

  mkdirSync(resolve(outputPath, '..'), { recursive: true });
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n');
  return report;
}

if (process.argv[1] && import.meta.url === new URL('file://' + resolve(process.argv[1])).href) {
  const outputPath = resolve(process.env.M1536C_OUTPUT ?? 'artifacts/m15-3-6c-calibration-report.json');
  const report = runM1536CExperiment({ outputPath });
  console.log(JSON.stringify({
    schema: report.schema,
    outputPath,
    trainingEpisodes: report.design.trainingEpisodes,
    trainingTransitions: report.training.totalTransitions,
    calibrationEpisodes: report.design.calibrationEpisodes,
    calibrationPredictions: report.calibration.predictionCount,
    calibrationPassed: report.calibration.passed,
    finalTestExecuted: report.design.finalTestExecuted,
    promotionAllowed: report.promotionAllowed
  }, null, 2));
}
