import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_CONFIG = Object.freeze({
  seed: 42, cells: 100, connectionProbability: 0.1, spectralRadius: 0.9,
  leak: 0.5, inputScale: 0.5, sequenceLength: 180, washout: 20,
  trainSequences: 24, testSequences: 12, delay: 5, ridge: 1e-2
});

export function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

export function buildReservoir(config) {
  const random = makeRandom(config.seed);
  const input = Array.from({ length: config.cells }, () => (random() * 2 - 1) * config.inputScale);
  const weights = Array.from({ length: config.cells }, () =>
    Array.from({ length: config.cells }, () =>
      random() < config.connectionProbability ? random() * 2 - 1 : 0));
  let vector = Array.from({ length: config.cells }, () => random() * 2 - 1);
  let norm = 1;
  for (let k = 0; k < 60; k++) {
    const next = weights.map(row => row.reduce((sum, w, j) => sum + w * vector[j], 0));
    norm = Math.sqrt(next.reduce((sum, x) => sum + x * x, 0)) || 1;
    vector = next.map(x => x / norm);
  }
  const radius = norm || 1;
  for (const row of weights) for (let j = 0; j < row.length; j++) row[j] = row[j] / radius * config.spectralRadius;
  return { input, weights };
}

function nextState(previous, bit, reservoir, config) {
  const { input, weights } = reservoir;
  return previous.map((old, i) => {
    let activation = input[i] * (bit * 2 - 1);
    const row = weights[i];
    for (let j = 0; j < row.length; j++) activation += row[j] * previous[j];
    const candidate = Math.tanh(activation);
    return (1 - config.leak) * old + config.leak * candidate;
  });
}

export function runSequence(bits, reservoir, config = DEFAULT_CONFIG) {
  let state = Array(config.cells).fill(0);
  for (const bit of bits) state = nextState(state, bit, reservoir, config);
  return state;
}

export function makeDatasetSeeds(config = DEFAULT_CONFIG) {
  return {
    train: Array.from({ length: config.trainSequences }, (_, i) => config.seed + 1009 * (i + 1)),
    test: Array.from({ length: config.testSequences }, (_, i) => config.seed + 1000003 + 9176 * (i + 1))
  };
}

function sequence(seed, length) {
  const random = makeRandom(seed);
  return Array.from({ length }, () => random() < 0.5 ? 0 : 1);
}

function solve(matrix, vector) {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++)
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-12) throw new Error('Singular readout matrix');
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = col; j <= n; j++) a[col][j] /= divisor;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map(row => row[n]);
}

function collect(sequenceBits, reservoir, config, accumulators = null) {
  let state = Array(config.cells).fill(0);
  const samples = [];
  for (let t = 0; t < sequenceBits.length; t++) {
    state = nextState(state, sequenceBits[t], reservoir, config);
    if (t >= config.washout + config.delay) {
      const features = [1, ...state];
      const target = sequenceBits[t - config.delay];
      if (accumulators) {
        for (let i = 0; i < features.length; i++) {
          accumulators.xy[i] += features[i] * target;
          for (let j = 0; j < features.length; j++)
            accumulators.xx[i][j] += features[i] * features[j];
        }
        accumulators.count++;
      } else samples.push({ features, target, baseline: sequenceBits[t] });
    }
  }
  return samples;
}

function makeAccumulators(size) {
  return { xx: Array.from({ length: size }, () => Array(size).fill(0)),
    xy: Array(size).fill(0), count: 0 };
}

export function runExperiment(overrides = {}) {
  const config = { ...DEFAULT_CONFIG, ...overrides };
  if (!Number.isInteger(config.seed) || config.cells !== 100 ||
      config.sequenceLength <= config.washout + config.delay ||
      config.trainSequences < 2 || config.testSequences < 1 ||
      !(config.connectionProbability > 0 && config.connectionProbability <= 1) ||
      !(config.leak > 0 && config.leak <= 1) || !(config.ridge > 0))
    throw new Error('Invalid R001 configuration');
  const reservoir = buildReservoir(config);
  const acc = makeAccumulators(config.cells + 1);
  const datasetSeeds = makeDatasetSeeds(config);
  for (const seed of datasetSeeds.train) {
    const bits = sequence(seed, config.sequenceLength);
    collect(bits, reservoir, config, acc);
  }
  for (let i = 0; i < acc.xx.length; i++) acc.xx[i][i] += config.ridge;
  const weights = solve(acc.xx, acc.xy);
  let correct = 0, baselineCorrect = 0, total = 0;
  for (const seed of datasetSeeds.test) {
    const bits = sequence(seed, config.sequenceLength);
    const samples = collect(bits, reservoir, config);
    for (const sample of samples) {
      const prediction = sample.features.reduce((sum, x, j) => sum + x * weights[j], 0) >= 0.5 ? 1 : 0;
      if (prediction === sample.target) correct++;
      if (sample.baseline === sample.target) baselineCorrect++;
      total++;
    }
  }
  const accuracy = correct / total;
  const baselineAccuracy = baselineCorrect / total;
  return {
    experiment: 'R001-fixed-software-reservoir', status: 'completed',
    config, trainSamples: acc.count, testSamples: total,
    reservoirAccuracy: Number(accuracy.toFixed(6)),
    persistenceBaselineAccuracy: Number(baselineAccuracy.toFixed(6)),
    improvement: Number((accuracy - baselineAccuracy).toFixed(6)),
    beatsBaseline: accuracy > baselineAccuracy,
    note: 'Synthetic delayed-bit recall only; this does not establish general reasoning or intelligence.'
  };
}

async function main() {
  const output = process.argv[2] ? resolve(process.argv[2]) : resolve(dirname(fileURLToPath(import.meta.url)), 'results/r001-result.json');
  const result = runExperiment();
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
  console.log('Artifact:', output);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
