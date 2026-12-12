import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cpuUsage, memoryUsage } from 'node:process';
import { fitConditionalForward, elasticNetAlphaMax, elasticNetAlphaGrid } from './clm-v012-selectors.mjs';
import { fitElasticNetActiveSet } from './clm-v013-active-set.mjs';
import { generateRows } from './representation-discovery-world.mjs';

export const CLM_V013_CALIBRATION_SEEDS = Object.freeze(Array.from({ length: 20 }, (_, i) => 5101 + i));
export const CLM_V013_SOLVER = Object.freeze({ coefficientChangeTolerance: 1e-7, kktTolerance: 1e-7, maxIterations: 20000, zeroCoefficientEpsilon: 1e-10 });
export const CLM_V012_A_KAPPAS = Object.freeze([0.25, 0.5, 1, 2, 4, 8]);
export const CLM_V012_B_RHOS = Object.freeze([0.25, 0.5, 0.75, 1]);
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const mae = (model, rows) => mean(rows.map(row => Math.abs(row.y - model.predict(row.x, row.action))));
const median = values => {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
};
const standardError = values => {
  if (values.length < 2) return 0;
  const average = mean(values);
  const variance = values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance / values.length);
};
const nonlinear = selected => selected.filter(index => index >= 11);
const jaccard = (a, b) => {
  const left = new Set(a), right = new Set(b);
  const intersection = [...left].filter(value => right.has(value)).length;
  const union = new Set([...left, ...right]).size;
  return union === 0 ? 1 : intersection / union;
};

/**
 * Deterministic one-standard-error rule. Errors are first averaged within each
 * seed so that five blocks from one seed do not masquerade as five independent
 * experimental units. The simplest eligible configuration wins.
 */
export function selectOneStandardError(configurations, complexity = item => item.meanFeatureCount) {
  if (!Array.isArray(configurations) || configurations.length === 0) throw new Error('configurations must be non-empty');
  const scored = configurations.map(item => {
    if (!Array.isArray(item.seedErrors) || item.seedErrors.length < 2 || item.seedErrors.some(value => !Number.isFinite(value))) {
      throw new Error('each configuration requires at least two finite seedErrors');
    }
    return { ...item, meanMae: mean(item.seedErrors), standardError: standardError(item.seedErrors) };
  });
  const best = scored.reduce((current, item) => item.meanMae < current.meanMae ? item : current);
  const eligible = scored.filter(item => item.meanMae <= best.meanMae + best.standardError);
  eligible.sort((a, b) => complexity(a) - complexity(b) || a.meanMae - b.meanMae || (a.gridOrder ?? 0) - (b.gridOrder ?? 0));
  return {
    selected: eligible[0],
    minimumErrorConfiguration: best,
    oneStandardError: best.standardError,
    eligibleKeys: eligible.map(item => item.key),
    diagnostics: scored.map(({ key, meanMae, standardError: se, meanFeatureCount }) => ({ key, meanMae, standardError: se, meanFeatureCount }))
  };
}

export function buildClmV013CalibrationGrid(trainingRows) {
  if (!Array.isArray(trainingRows) || trainingRows.length === 0) throw new Error('trainingRows must be non-empty');
  const candidateA = CLM_V012_A_KAPPAS.map((kappa, gridOrder) => ({
    key: `A:kappa=${kappa}`, method: 'A', gridOrder, options: { kappa }
  }));
  const candidateB = CLM_V012_B_RHOS.flatMap(rho => {
    const alphaMax = elasticNetAlphaMax(trainingRows, rho);
    return elasticNetAlphaGrid(alphaMax, 20).map((alpha, index) => ({
      key: `B:rho=${rho}:alphaIndex=${index}`, method: 'B', gridOrder: CLM_V012_A_KAPPAS.length + CLM_V012_B_RHOS.indexOf(rho) * 20 + index,
      options: { rho, alphaFraction: alpha / alphaMax, alphaIndex: index }
    }));
  });
  return [...candidateA, ...candidateB];
}

function fitConfiguration(trainingRows, configuration, initialCoefficients = null, warmStartFromAlphaIndex = null) {
  return configuration.method === 'A'
    ? fitConditionalForward(trainingRows, { kappa: configuration.options.kappa })
    : fitElasticNetActiveSet(trainingRows, {
      rho: configuration.options.rho,
      alpha: elasticNetAlphaMax(trainingRows, configuration.options.rho) * configuration.options.alphaFraction,
      tolerance: CLM_V013_SOLVER.coefficientChangeTolerance,
      kktTolerance: CLM_V013_SOLVER.kktTolerance,
      maxIterations: CLM_V013_SOLVER.maxIterations,
      initialCoefficients,
      warmStartFromAlphaIndex
    });
}

function generateV013CalibrationSeed(seed) {
  if (!CLM_V013_CALIBRATION_SEEDS.includes(seed)) throw new Error('seed is outside the authorised calibration partition');
  const mapSeed = seed * 31 + 1;
  const trainingRows = [
    ...generateRows({ seed: seed * 31 + 2, mapSeed, count: 700, actionMode: 'isolated' }),
    ...generateRows({ seed: seed * 31 + 3, mapSeed, count: 40, actionMode: 'joint' })
  ];
  const blocks = Array.from({ length: 5 }, (_, block) =>
    generateRows({ seed: seed * 31 + 4 + block, mapSeed, count: 60, actionMode: 'joint' }));
  return { seed, trainingRows, blocks };
}

/** Summarise feature identity and prediction stability across resample fits. */
export function summariseClmV012Stability(models, evaluationRows) {
  if (!Array.isArray(models) || models.length < 2 || !Array.isArray(evaluationRows) || evaluationRows.length === 0) {
    throw new Error('stability requires at least two models and non-empty evaluationRows');
  }
  const sets = models.map(model => nonlinear(model.selected));
  const allFeatures = [...new Set(sets.flat())].sort((a, b) => a - b);
  const frequencies = allFeatures.map(feature => ({
    feature, selectedIn: sets.filter(set => set.includes(feature)).length,
    selectionRate: sets.filter(set => set.includes(feature)).length / sets.length
  }));
  const pairs = [];
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) pairs.push(jaccard(sets[i], sets[j]));
  const predictionRanges = evaluationRows.map(row => {
    const predictions = models.map(model => model.predict(row.x, row.action));
    return Math.max(...predictions) - Math.min(...predictions);
  });
  return {
    resampleCount: models.length,
    nonlinearSelectionFrequencies: frequencies,
    meanPairwiseJaccard: mean(pairs),
    meanPredictionRange: mean(predictionRanges),
    medianPredictionRange: median(predictionRanges),
    maximumPredictionRange: Math.max(...predictionRanges)
  };
}

function evaluateConfiguration(trainingRows, blocks, configuration, seed, initialCoefficients = null, warmStartFromAlphaIndex = null) {
  const started = performance.now();
  const cpuBefore = cpuUsage();
  const heapBefore = memoryUsage().heapUsed;
  const model = fitConfiguration(trainingRows, configuration, initialCoefficients, warmStartFromAlphaIndex);
  const cpu = cpuUsage(cpuBefore);
  return {
    model,
    blockMae: blocks.map(block => mae(model, block)),
    featureCount: model.selected.length,
    selected: model.selected.slice(),
    nonlinearFeatureCount: nonlinear(model.selected).length,
    elapsedMs: performance.now() - started,
    cpuUserMicros: cpu.user,
    cpuSystemMicros: cpu.system,
    heapDeltaBytes: memoryUsage().heapUsed - heapBefore,
    solverIterations: model.iterations ?? 0,
    kktResidual: model.kktResidual ?? null,
    maximumCoefficientChange: model.maximumCoefficientChange ?? null,
    warmStarted: model.warmStarted ?? false,
    seed
  };
}

/**
 * Execute only the calibration partition. This function is intentionally not
 * called by CI or unit tests. Do not run until the user explicitly authorises
 * calibration execution.
 */
export function runClmV013Calibration() {
  const seedData = CLM_V013_CALIBRATION_SEEDS.map(generateV013CalibrationSeed);
  const configurations = buildClmV013CalibrationGrid(seedData[0].trainingRows);
  const warmStarts = new Map();
  const results = configurations.map(configuration => {
    const perSeed = seedData.map(({ seed, trainingRows, blocks }) => {
      const warmKey = configuration.method === 'B' ? `${seed}:${configuration.options.rho}` : null;
      const previous = warmKey ? warmStarts.get(warmKey) : null;
      let evaluation;
      try {
        evaluation = evaluateConfiguration(
          trainingRows, blocks, configuration, seed,
          previous?.coefficients ?? null, previous?.alphaIndex ?? null
        );
      } catch (error) {
        const context = {
          seed, configuration: configuration.key, method: configuration.method,
          rho: configuration.options.rho ?? null,
          alphaIndex: configuration.options.alphaIndex ?? null,
          alphaFraction: configuration.options.alphaFraction ?? null,
          alphaMax: configuration.method === 'B' ? elasticNetAlphaMax(trainingRows, configuration.options.rho) : null,
          solverDiagnostics: error.diagnostics ?? null
        };
        error.message = `CLM calibration fit failed: ${JSON.stringify(context)}; ${error.message}`;
        error.calibrationContext = context;
        throw error;
      }
      if (warmKey) warmStarts.set(warmKey, {
        coefficients: evaluation.model.standardizedCoefficients.slice(),
        alphaIndex: configuration.options.alphaIndex
      });
      return {
        seed, blockMae: evaluation.blockMae,
        meanMae: mean(evaluation.blockMae),
        featureCount: evaluation.featureCount,
        selected: evaluation.selected,
        alpha: evaluation.model.alpha ?? null,
        alphaMax: configuration.method === 'B' ? elasticNetAlphaMax(trainingRows, configuration.options.rho) : null,
        solver: {
          iterations: evaluation.solverIterations,
          kktResidual: evaluation.kktResidual,
          maximumCoefficientChange: evaluation.maximumCoefficientChange,
          warmStarted: evaluation.warmStarted
        },
        resources: {
          elapsedMs: evaluation.elapsedMs, cpuUserMicros: evaluation.cpuUserMicros,
          cpuSystemMicros: evaluation.cpuSystemMicros, heapDeltaBytes: evaluation.heapDeltaBytes,
          solverIterations: evaluation.solverIterations
        }
      };
    });
    return {
      ...configuration,
      seedErrors: perSeed.map(item => item.meanMae),
      meanFeatureCount: mean(perSeed.map(item => item.featureCount)),
      perSeed
    };
  });

  const candidateA = selectOneStandardError(results.filter(item => item.method === 'A'));
  const candidateB = selectOneStandardError(results.filter(item => item.method === 'B'));
  const selected = [candidateA.selected, candidateB.selected];
  const stability = {};
  for (const chosen of selected) {
    const perSeed = [];
    for (const { seed, trainingRows, blocks } of seedData) {
      const models = blocks.map((_, heldBlock) => {
        const resampledTraining = trainingRows.concat(...blocks.filter((__, index) => index !== heldBlock));
        return fitConfiguration(resampledTraining, chosen);
      });
      const evaluationRows = blocks.flat();
      perSeed.push({ seed, ...summariseClmV012Stability(models, evaluationRows) });
    }
    stability[chosen.method] = {
      perSeed,
      meanPairwiseJaccard: mean(perSeed.map(item => item.meanPairwiseJaccard)),
      meanPredictionRange: mean(perSeed.map(item => item.meanPredictionRange)),
      meanMaximumPredictionRange: mean(perSeed.map(item => item.maximumPredictionRange))
    };
  }

  return {
    experiment: 'CLM v0.1.3 calibration-only configuration selection',
    status: 'calibration results only; confirmatory partitions were not generated or read',
    protocol: {
      seeds: CLM_V013_CALIBRATION_SEEDS,
      solver: CLM_V013_SOLVER,
      trainingRowsPerSeed: 740, calibrationBlocksPerSeed: 5,
      rowsPerCalibrationBlock: 60, candidateAKappas: CLM_V012_A_KAPPAS,
      candidateBRhos: CLM_V012_B_RHOS, alphaValuesPerRho: 20,
      oneStandardErrorUnit: 'seed-level mean across five calibration blocks',
      tieBreak: 'fewest mean selected features, then lower MAE, then frozen grid order'
    },
    freezeRecord: {
      candidateA: { key: candidateA.selected.key, options: candidateA.selected.options },
      candidateB: { key: candidateB.selected.key, options: candidateB.selected.options,
        alphaRule: 'alpha = alphaMax(training partition, rho) * alphaFraction' },
      protocolId: 'CLM-V0.1.3-FRESH-VALIDATION-PROTOCOL',
      solver: CLM_V013_SOLVER,
      runtime: { node: process.version, platform: process.platform, architecture: process.arch },
      sourceCommit: process.env.BRAIN_OS_SOURCE_COMMIT ?? process.env.GITHUB_SHA ?? null,
      selectedAt: new Date().toISOString(),
      note: 'Freeze this record and source commit before any confirmatory run.'
    },
    selection: {
      candidateA: { ...candidateA, selected: { key: candidateA.selected.key, options: candidateA.selected.options } },
      candidateB: { ...candidateB, selected: { key: candidateB.selected.key, options: candidateB.selected.options } }
    },
    stability,
    perConfiguration: results.map(({ method, key, options, meanMae, standardError: se, meanFeatureCount, perSeed }) => ({
      method, key, options, meanMae, standardError: se, meanFeatureCount, perSeed
    }))
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = runClmV013Calibration();
  console.log(JSON.stringify(result, null, 2));
}
