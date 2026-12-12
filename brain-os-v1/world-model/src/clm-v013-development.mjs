import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateRows } from './representation-discovery-world.mjs';
import { elasticNetAlphaMax, elasticNetAlphaGrid } from './clm-v012-selectors.mjs';
import { fitElasticNetActiveSet } from './clm-v013-active-set.mjs';
import { CLM_V013_SOLVER, CLM_V013_CALIBRATION_SEEDS } from './clm-v013-calibration.mjs';

export const CLM_V013_DEVELOPMENT_SEEDS = Object.freeze(Array.from({ length: 10 }, (_, i) => 5001 + i));
const RHOS = Object.freeze([0.25, 0.5, 0.75, 1]);
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

export function runClmV013DevelopmentSweep() {
  if (CLM_V013_DEVELOPMENT_SEEDS.some(seed => CLM_V013_CALIBRATION_SEEDS.includes(seed))) {
    throw new Error('development and calibration seed partitions overlap');
  }
  const started = performance.now();
  const results = [];
  for (const seed of CLM_V013_DEVELOPMENT_SEEDS) {
    const mapSeed = seed * 31 + 1;
    const trainingRows = [
      ...generateRows({ seed: seed * 31 + 2, mapSeed, count: 700, actionMode: 'isolated' }),
      ...generateRows({ seed: seed * 31 + 3, mapSeed, count: 40, actionMode: 'joint' })
    ];
    for (const rho of RHOS) {
      const alphaMax = elasticNetAlphaMax(trainingRows, rho);
      const alphas = elasticNetAlphaGrid(alphaMax, 20);
      let coefficients = null;
      let previousAlphaIndex = null;
      for (let alphaIndex = 0; alphaIndex < alphas.length; alphaIndex++) {
        const fitStarted = performance.now();
        let model;
        try {
          model = fitElasticNetActiveSet(trainingRows, {
          alpha: alphas[alphaIndex], rho,
          tolerance: CLM_V013_SOLVER.coefficientChangeTolerance,
          order: 'cyclic',
          kktTolerance: CLM_V013_SOLVER.kktTolerance,
          maxIterations: CLM_V013_SOLVER.maxIterations,
          initialCoefficients: coefficients,
          warmStartFromAlphaIndex: previousAlphaIndex
          });
        } catch (error) {
          error.message = `development seed=${seed}, rho=${rho}, alphaIndex=${alphaIndex}, alpha=${alphas[alphaIndex]}: ${error.message}`;
          throw error;
        }
        if (!model.converged || model.kktResidual > CLM_V013_SOLVER.kktTolerance) {
          throw new Error(`v0.1.3 development path failed: seed=${seed}, rho=${rho}, alphaIndex=${alphaIndex}, iterations=${model.iterations}, kkt=${model.kktResidual}`);
        }
        results.push({
          seed, rho, alphaIndex, alpha: alphas[alphaIndex], alphaMax,
          iterations: model.iterations, kktResidual: model.kktResidual,
          maximumCoefficientChange: model.maximumCoefficientChange,
          objective: model.objective, selectedFeatureCount: model.selected.length,
          warmStarted: model.warmStarted, warmStartFromAlphaIndex: model.warmStartFromAlphaIndex,
          elapsedMs: performance.now() - fitStarted
        });
        coefficients = model.standardizedCoefficients.slice();
        previousAlphaIndex = alphaIndex;
      }
    }
  }
  return {
    experiment: 'CLM v0.1.3 development-only elastic-net path validation',
    status: 'development seeds only; no calibration or confirmatory seeds generated',
    seedPartition: CLM_V013_DEVELOPMENT_SEEDS,
    rhoGrid: RHOS,
    alphaValuesPerRho: 20,
    solver: CLM_V013_SOLVER,
    fitCount: results.length,
    allConverged: results.every(item => item.kktResidual <= CLM_V013_SOLVER.kktTolerance),
    meanIterations: mean(results.map(item => item.iterations)),
    maximumIterations: Math.max(...results.map(item => item.iterations)),
    meanElapsedMs: mean(results.map(item => item.elapsedMs)),
    totalElapsedMs: performance.now() - started,
    perFit: results
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(JSON.stringify(runClmV013DevelopmentSweep(), null, 2));
}
