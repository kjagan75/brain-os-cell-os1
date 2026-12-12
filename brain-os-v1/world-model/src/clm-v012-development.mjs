import { performance } from 'node:perf_hooks';
import { fitConditionalForward, fitElasticNet, elasticNetAlphaMax } from './clm-v012-selectors.mjs';
import { generateRows } from './representation-discovery-world.mjs';

const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const mae = (model, rows) => mean(rows.map(row => Math.abs(row.y - model.predict(row.x, row.action))));

export function runClmV012Development() {
  const perSeed = [];
  for (let seed = 2001; seed <= 2010; seed++) {
    const mapSeed = seed + 100;
    const training = [
      ...generateRows({ seed: seed * 10 + 1, mapSeed, count: 700, actionMode: 'isolated' }),
      ...generateRows({ seed: seed * 10 + 2, mapSeed, count: 40, actionMode: 'joint' })
    ];
    const heldOut = generateRows({ seed: seed * 10 + 3, mapSeed, count: 500, actionMode: 'joint' });
    const started = performance.now();
    const candidateA = fitConditionalForward(training, { kappa: 2 });
    const candidateAMs = performance.now() - started;
    const alphaMax = elasticNetAlphaMax(training, 0.75);
    const candidateBStarted = performance.now();
    const candidateB = fitElasticNet(training, { alpha: alphaMax * 0.1, rho: 0.75 });
    const candidateBMs = performance.now() - candidateBStarted;
    perSeed.push({
      seed,
      trainingRows: training.length,
      heldOutRows: heldOut.length,
      candidateA: { mae: mae(candidateA, heldOut), featureCount: candidateA.selected.length, selected: candidateA.selected, elapsedMs: candidateAMs, rejectedCandidates: candidateA.rejectedCandidates.length },
      candidateB: { mae: mae(candidateB, heldOut), featureCount: candidateB.selected.length, selected: candidateB.selected, alpha: candidateB.alpha, rho: candidateB.rho, iterations: candidateB.iterations, elapsedMs: candidateBMs }
    });
  }
  return {
    experiment: 'CLM v0.1.2 development-only selector and solver smoke evaluation',
    status: 'development diagnostics only; not calibration or confirmatory evidence',
    seeds: { first: 2001, last: 2010 },
    fixedDiagnosticSettings: { candidateA_kappa: 2, candidateB_rho: 0.75, candidateB_alpha_fraction_of_training_alpha_max: 0.1 },
    aggregates: {
      candidateA_mae: mean(perSeed.map(row => row.candidateA.mae)),
      candidateA_feature_count: mean(perSeed.map(row => row.candidateA.featureCount)),
      candidateA_elapsed_ms: mean(perSeed.map(row => row.candidateA.elapsedMs)),
      candidateB_mae: mean(perSeed.map(row => row.candidateB.mae)),
      candidateB_feature_count: mean(perSeed.map(row => row.candidateB.featureCount)),
      candidateB_iterations: mean(perSeed.map(row => row.candidateB.iterations)),
      candidateB_elapsed_ms: mean(perSeed.map(row => row.candidateB.elapsedMs))
    },
    perSeed
  };
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(runClmV012Development(), null, 2));
