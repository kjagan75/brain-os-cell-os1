import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { makeRandom } from './r001.mjs';

export const R001_2_SEEDS = Object.freeze([53, 54, 55, 56, 57, 58, 59, 60, 61, 62]);
export const R001_2_DELAYS = Object.freeze([1, 2, 5, 10, 20]);
export const R001_2_CONFIG = Object.freeze({
  cells: 100, connectionProbability: 0.1, targetSpectralRadius: 0.9,
  leak: 0.5, inputScale: 0.5, sequenceLength: 180, washout: 20,
  trainSequences: 24, testSequences: 12, ridge: 1e-2
});

function maxAbsOffDiagonal(matrix) {
  let maximum = 0;
  for (let i = 0; i < matrix.length; i++) {
    for (let j = i + 1; j < matrix.length; j++) maximum = Math.max(maximum, Math.abs(matrix[i][j]));
  }
  return maximum;
}

// Jacobi rotations provide eigenvalues for a real symmetric matrix without
// relying on the non-symmetric real-vector power-iteration approximation.
export function symmetricEigenvalues(matrix, tolerance = 1e-12) {
  const n = matrix.length;
  if (!n || matrix.some(row => row.length !== n)) throw new Error('Expected a non-empty square matrix');
  const a = matrix.map(row => [...row]);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(a[i][j] - a[j][i]) > tolerance) throw new Error('Matrix must be symmetric');
    }
  }
  let converged = false;
  for (let sweep = 0; sweep < 100; sweep++) {
    let rotated = false;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const app = a[p][p], aqq = a[q][q], apq = a[p][q];
        if (Math.abs(apq) <= tolerance) continue;
        const theta = 0.5 * Math.atan2(2 * apq, aqq - app);
        const c = Math.cos(theta), s = Math.sin(theta);
        for (let k = 0; k < n; k++) {
          if (k === p || k === q) continue;
          const akp = a[k][p], akq = a[k][q];
          const newP = c * akp - s * akq;
          const newQ = s * akp + c * akq;
          a[k][p] = newP; a[p][k] = newP;
          a[k][q] = newQ; a[q][k] = newQ;
        }
        a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
        a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
        a[p][q] = 0; a[q][p] = 0;
        rotated = true;
      }
    }
    if (!rotated || maxAbsOffDiagonal(a) <= tolerance * 10) {
      converged = true;
      break;
    }
  }
  if (!converged) throw new Error('Symmetric eigensolver did not converge');
  return a.map((row, i) => row[i]);
}

export function buildR0012Reservoir(seed, config = R001_2_CONFIG) {
  const random = makeRandom(seed);
  const input = Array.from({ length: config.cells }, () => (random() * 2 - 1) * config.inputScale);
  const weights = Array.from({ length: config.cells }, () => Array(config.cells).fill(0));
  for (let i = 0; i < config.cells; i++) {
    for (let j = i + 1; j < config.cells; j++) {
      if (random() < config.connectionProbability) {
        const value = random() * 2 - 1;
        weights[i][j] = value;
        weights[j][i] = value;
      }
    }
  }
  const rawEigenvalues = symmetricEigenvalues(weights);
  const rawRadius = Math.max(...rawEigenvalues.map(value => Math.abs(value)));
  if (!(rawRadius > 0) || !Number.isFinite(rawRadius)) throw new Error('Invalid recurrent matrix spectral radius');
  const scale = config.targetSpectralRadius / rawRadius;
  for (const row of weights) for (let j = 0; j < row.length; j++) row[j] *= scale;
  const measuredRadius = Math.max(...symmetricEigenvalues(weights).map(value => Math.abs(value)));
  if (Math.abs(measuredRadius - config.targetSpectralRadius) > 1e-8) {
    throw new Error('Scaled recurrent matrix missed the target spectral radius');
  }
  return { input, weights, rawSpectralRadius: rawRadius, measuredSpectralRadius: measuredRadius };
}

function sequence(seed, length) {
  const random = makeRandom(seed);
  return Array.from({ length }, () => random() < 0.5 ? 0 : 1);
}

export function makeR0012DatasetSeeds(seed, config = R001_2_CONFIG) {
  return {
    train: Array.from({ length: config.trainSequences }, (_, i) => seed + 1009 * (i + 1)),
    test: Array.from({ length: config.testSequences }, (_, i) => seed + 1000003 + 9176 * (i + 1))
  };
}

function collectArm(seed, reservoir, recurrent, config) {
  const started = performance.now();
  const datasetSeeds = makeR0012DatasetSeeds(seed, config);
  const featureRows = [];
  const targets = Object.fromEntries(R001_2_DELAYS.map(delay => [delay, []]));
  const testRows = [];
  const testTargets = Object.fromEntries(R001_2_DELAYS.map(delay => [delay, []]));
  const persistenceTargets = Object.fromEntries(R001_2_DELAYS.map(delay => [delay, []]));
  let maxAbsState = 0, saturated = 0, stateCount = 0;

  const runSet = (seeds, isTraining) => {
    for (const sequenceSeed of seeds) {
      const bits = sequence(sequenceSeed, config.sequenceLength);
      let state = Array(config.cells).fill(0);
      for (let t = 0; t < bits.length; t++) {
        const signal = bits[t] * 2 - 1;
        const next = Array(config.cells);
        for (let i = 0; i < config.cells; i++) {
          let activation = reservoir.input[i] * signal;
          if (recurrent) {
            const row = reservoir.weights[i];
            for (let j = 0; j < config.cells; j++) activation += row[j] * state[j];
          }
          // The control is stateless: disabling W also removes state carry-over.
          // Otherwise the leak term itself would remain a recurrent memory path.
          const candidate = Math.tanh(activation);
          const value = recurrent ? (1 - config.leak) * state[i] + config.leak * candidate : candidate;
          if (!Number.isFinite(value)) throw new Error('Non-finite reservoir state');
          next[i] = value;
          maxAbsState = Math.max(maxAbsState, Math.abs(value));
          if (Math.abs(value) >= 0.99) saturated++;
          stateCount++;
        }
        state = next;
        if (t >= config.washout + Math.max(...R001_2_DELAYS)) {
          const features = [1, ...state];
          const targetRows = isTraining ? targets : testTargets;
          (isTraining ? featureRows : testRows).push(features);
          for (const delay of R001_2_DELAYS) {
            targetRows[delay].push(bits[t - delay]);
            if (!isTraining) persistenceTargets[delay].push(bits[t]);
          }
        }
      }
    }
  };

  runSet(datasetSeeds.train, true);
  runSet(datasetSeeds.test, false);
  return {
    featureRows, targets, testRows, testTargets, persistenceTargets,
    stability: { maxAbsState, saturationFraction: stateCount ? saturated / stateCount : 0 },
    elapsedMs: Number((performance.now() - started).toFixed(3))
  };
}

function gramMatrix(rows, dimension) {
  const gram = Array.from({ length: dimension }, () => Array(dimension).fill(0));
  for (const features of rows) {
    for (let i = 0; i < dimension; i++) {
      const value = features[i];
      for (let j = 0; j < dimension; j++) gram[i][j] += value * features[j];
    }
  }
  return gram;
}

function solve(matrix, vector) {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    }
    if (Math.abs(a[pivot][col]) < 1e-12) throw new Error('Singular R001.2 readout matrix');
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

function fitReadouts(arm, config) {
  const dimension = config.cells + 1;
  const gram = gramMatrix(arm.featureRows, dimension);
  for (let i = 0; i < dimension; i++) gram[i][i] += config.ridge;
  const results = {};
  for (const delay of R001_2_DELAYS) {
    const xy = Array(dimension).fill(0);
    const labels = arm.targets[delay];
    for (let sample = 0; sample < arm.featureRows.length; sample++) {
      const features = arm.featureRows[sample], target = labels[sample];
      for (let i = 0; i < dimension; i++) xy[i] += features[i] * target;
    }
    const weights = solve(gram, xy);
    let correct = 0;
    for (let sample = 0; sample < arm.testRows.length; sample++) {
      const prediction = arm.testRows[sample].reduce((sum, value, i) => sum + value * weights[i], 0) >= 0.5 ? 1 : 0;
      if (prediction === arm.testTargets[delay][sample]) correct++;
    }
    let baselineCorrect = 0;
    for (let i = 0; i < arm.persistenceTargets[delay].length; i++) {
      if (arm.persistenceTargets[delay][i] === arm.testTargets[delay][i]) baselineCorrect++;
    }
    results[delay] = {
      reservoirAccuracy: correct / arm.testRows.length,
      persistenceBaselineAccuracy: baselineCorrect / arm.testRows.length,
      testSamples: arm.testRows.length,
      trainSamples: arm.featureRows.length
    };
  }
  return results;
}

function summarize(values) {
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.length > 1
    ? values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1)
    : 0;
  return { mean: average, sampleStdDev: Math.sqrt(variance) };
}

function round(value) { return Number(value.toFixed(6)); }

export function runR0012Seed(seed, config = R001_2_CONFIG) {
  if (!Number.isInteger(seed) || seed < 53 || seed > 62) throw new Error('R001.2 seed must be in the approved range 53–62');
  const reservoir = buildR0012Reservoir(seed, config);
  const recurrentStarted = performance.now();
  const recurrent = collectArm(seed, reservoir, true, config);
  const recurrentScores = fitReadouts(recurrent, config);
  const recurrentElapsedMs = Number((performance.now() - recurrentStarted).toFixed(3));
  const noRecurrenceStarted = performance.now();
  const noRecurrence = collectArm(seed, reservoir, false, config);
  const noRecurrenceScores = fitReadouts(noRecurrence, config);
  const noRecurrenceElapsedMs = Number((performance.now() - noRecurrenceStarted).toFixed(3));
  const byDelay = {};
  for (const delay of R001_2_DELAYS) {
    const rec = recurrentScores[delay], control = noRecurrenceScores[delay];
    byDelay[delay] = {
      recurrentAccuracy: round(rec.reservoirAccuracy),
      recurrenceDisabledAccuracy: round(control.reservoirAccuracy),
      persistenceBaselineAccuracy: round(rec.persistenceBaselineAccuracy),
      recurrentMinusControl: round(rec.reservoirAccuracy - control.reservoirAccuracy),
      recurrentMinusPersistence: round(rec.reservoirAccuracy - rec.persistenceBaselineAccuracy),
      trainSamples: rec.trainSamples,
      testSamples: rec.testSamples
    };
  }
  return {
    seed, measuredSpectralRadius: reservoir.measuredSpectralRadius,
    stability: { recurrent: recurrent.stability, recurrenceDisabled: noRecurrence.stability },
    executionMs: { recurrent: recurrentElapsedMs, recurrenceDisabled: noRecurrenceElapsedMs },
    byDelay
  };
}

export function runR0012(seeds = R001_2_SEEDS, config = R001_2_CONFIG) {
  if (!Array.isArray(seeds) || seeds.length !== 10 || new Set(seeds).size !== 10 ||
      seeds.some(seed => !Number.isInteger(seed) || seed < 53 || seed > 62)) {
    throw new Error('R001.2 requires the ten approved fresh seeds 53–62 exactly once');
  }
  const perSeed = seeds.map(seed => runR0012Seed(seed, config));
  const summaryByDelay = {};
  for (const delay of R001_2_DELAYS) {
    const values = perSeed.map(result => result.byDelay[delay]);
    const rec = summarize(values.map(value => value.recurrentAccuracy));
    const control = summarize(values.map(value => value.recurrenceDisabledAccuracy));
    const persistence = summarize(values.map(value => value.persistenceBaselineAccuracy));
    const paired = summarize(values.map(value => value.recurrentMinusControl));
    summaryByDelay[delay] = {
      recurrentAccuracy: { mean: round(rec.mean), sampleStdDev: round(rec.sampleStdDev) },
      recurrenceDisabledAccuracy: { mean: round(control.mean), sampleStdDev: round(control.sampleStdDev) },
      persistenceBaselineAccuracy: { mean: round(persistence.mean), sampleStdDev: round(persistence.sampleStdDev) },
      pairedRecurrentMinusControl: { mean: round(paired.mean), sampleStdDev: round(paired.sampleStdDev) },
      seedsRecurrentBeatsControl: values.filter(value => value.recurrentMinusControl > 0).length
    };
  }
  const meanRadius = summarize(perSeed.map(result => result.measuredSpectralRadius));
  const meanRuntime = {
    recurrent: summarize(perSeed.map(result => result.executionMs.recurrent)),
    recurrenceDisabled: summarize(perSeed.map(result => result.executionMs.recurrenceDisabled))
  };
  return {
    experiment: 'R001.2-recurrent-control-and-temporal-memory-profile',
    status: 'completed',
    protocol: {
      seeds: [...seeds], delays: [...R001_2_DELAYS], config: { ...config },
      cells: 100, arms: ['symmetric-recurrent-reservoir', 'same-input-projection-stateless-input-only-control'],
      samePairedSequences: true, trainSequences: config.trainSequences, testSequences: config.testSequences,
      washout: config.washout, commonUsableStepsPerSequence: config.sequenceLength - config.washout - Math.max(...R001_2_DELAYS),
      trainSamplesPerDelayPerSeed: (config.sequenceLength - config.washout - Math.max(...R001_2_DELAYS)) * config.trainSequences,
      testSamplesPerDelayPerSeed: (config.sequenceLength - config.washout - Math.max(...R001_2_DELAYS)) * config.testSequences,
      readout: 'ridge regression with fixed lambda 0.01; one readout per arm and delay',
      scaling: 'real symmetric matrix; Jacobi eigenvalue rotations; scale maximum absolute eigenvalue to 0.9',
      noTestSetTuning: true
    },
    perSeed, summaryByDelay,
    diagnostics: {
      measuredSpectralRadius: { mean: round(meanRadius.mean), sampleStdDev: round(meanRadius.sampleStdDev) },
      executionMs: {
        recurrentMean: round(meanRuntime.recurrent.mean),
        recurrenceDisabledMean: round(meanRuntime.recurrenceDisabled.mean)
      },
      stateStability: 'maximum absolute activation and fraction of activations with absolute value >= 0.99 are reported per seed and arm'
    },
    interpretation: 'Seed-level paired comparison on synthetic delayed-bit recall only. Time steps within sequences are correlated. This does not establish general reasoning or intelligence.'
  };
}

async function main() {
  const output = process.argv[2] ? resolve(process.argv[2]) :
    resolve(dirname(fileURLToPath(import.meta.url)), 'results/r001.2-control-profile.json');
  const result = runR0012();
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
  console.log('Artifact:', output);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
