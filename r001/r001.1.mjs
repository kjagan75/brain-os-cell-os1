import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CONFIG, runExperiment } from './r001.mjs';

export const CONFIRMATION_SEEDS = Object.freeze([43, 44, 45, 46, 47, 48, 49, 50, 51, 52]);

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function sampleStandardDeviation(values) {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1));
}

export function runConfirmation(seeds = CONFIRMATION_SEEDS) {
  if (!Array.isArray(seeds) || seeds.length !== 10 ||
      seeds.some(seed => !Number.isInteger(seed) || seed < 43 || seed > 52) ||
      new Set(seeds).size !== 10 || seeds.includes(DEFAULT_CONFIG.seed)) {
    throw new Error('R001.1 requires the ten predeclared fresh seeds 43–52 exactly once');
  }

  const results = seeds.map(seed => runExperiment({ seed }));
  const reservoir = results.map(result => result.reservoirAccuracy);
  const baseline = results.map(result => result.persistenceBaselineAccuracy);
  const improvements = results.map(result => result.improvement);
  const reservoirMean = mean(reservoir);
  const baselineMean = mean(baseline);
  const improvementMean = mean(improvements);

  return {
    experiment: 'R001.1-multiseed-confirmation',
    status: 'completed',
    protocol: {
      seeds: [...seeds],
      seedCount: seeds.length,
      fixedConfig: { ...DEFAULT_CONFIG, seed: undefined },
      task: 'five-step delayed-bit recall',
      primaryMetric: 'mean per-seed reservoir accuracy minus mean per-seed persistence-baseline accuracy',
      summaryStatistic: 'arithmetic mean and sample standard deviation across seeds',
      testSequencesPerSeed: DEFAULT_CONFIG.testSequences,
      testSamplesPerSeed: (DEFAULT_CONFIG.sequenceLength - DEFAULT_CONFIG.washout - DEFAULT_CONFIG.delay) * DEFAULT_CONFIG.testSequences,
      noTestSetTuning: true
    },
    perSeed: results.map(result => ({
      seed: result.config.seed,
      trainSamples: result.trainSamples,
      testSamples: result.testSamples,
      reservoirAccuracy: result.reservoirAccuracy,
      persistenceBaselineAccuracy: result.persistenceBaselineAccuracy,
      improvement: result.improvement,
      beatsBaseline: result.beatsBaseline
    })),
    summary: {
      meanReservoirAccuracy: Number(reservoirMean.toFixed(6)),
      sampleStdDevReservoirAccuracy: Number(sampleStandardDeviation(reservoir).toFixed(6)),
      meanPersistenceBaselineAccuracy: Number(baselineMean.toFixed(6)),
      sampleStdDevPersistenceBaselineAccuracy: Number(sampleStandardDeviation(baseline).toFixed(6)),
      meanImprovement: Number(improvementMean.toFixed(6)),
      sampleStdDevImprovement: Number(sampleStandardDeviation(improvements).toFixed(6)),
      seedsBeatingBaseline: improvements.filter(value => value > 0).length,
      allSeedsBeatBaseline: improvements.every(value => value > 0),
      meanBeatsBaseline: improvementMean > 0
    },
    interpretation: 'Descriptive confirmation across ten fresh seeds on one synthetic task. Test samples within each sequence are temporally correlated; seeds, not individual time steps, are the replication units. This does not establish general reasoning or intelligence.'
  };
}

async function main() {
  const output = process.argv[2]
    ? resolve(process.argv[2])
    : resolve(dirname(fileURLToPath(import.meta.url)), 'results/r001.1-confirmation.json');
  const result = runConfirmation();
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
  console.log('Artifact:', output);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
