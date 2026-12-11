import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import {
  R001_2_CONFIG, R001_2_DELAYS, buildR0012Reservoir,
  makeR0012DatasetSeeds, symmetricEigenvalues
} from './r001.2.mjs';
import { makeRandom } from './r001.mjs';

export const R002_SEEDS = Object.freeze([63, 64, 65, 66, 67, 68, 69, 70, 71, 72]);
export const R002_LEARNING_RATE = 0.001;
export const R002_T_CRITICAL_95_DF9 = 2.262157162740992;

function cloneMatrix(matrix) { return matrix.map(row => [...row]); }
function round(value) { return Number(value.toFixed(6)); }

function sequence(seed, length) {
  const random = makeRandom(seed);
  return Array.from({ length }, () => random() < 0.5 ? 0 : 1);
}

function matrixRadius(matrix) {
  return Math.max(...symmetricEigenvalues(matrix).map(value => Math.abs(value)));
}

function scaleToRadius(matrix, target) {
  const radiusBefore = matrixRadius(matrix);
  if (!(radiusBefore > 0) || !Number.isFinite(radiusBefore)) {
    throw new Error('Adaptive recurrent matrix has an invalid spectral radius');
  }
  const factor = target / radiusBefore;
  for (const row of matrix) for (let j = 0; j < row.length; j++) row[j] *= factor;
  const radiusAfter = matrixRadius(matrix);
  if (!Number.isFinite(radiusAfter) || Math.abs(radiusAfter - target) > 1e-8) {
    throw new Error('Adapted matrix failed spectral-radius rescaling');
  }
  return { radiusBefore, radiusAfter, scaleFactor: factor };
}

/**
 * Apply one symmetric local Oja-style update to the existing undirected edges.
 * The edge list is derived once from the original sparse mask; no new edge is
 * created and absent edges are never visited.
 */
export function applyOjaUpdate(weights, state, edges, eta = R002_LEARNING_RATE) {
  for (const [i, j] of edges) {
    const xi = state[i], xj = state[j], old = weights[i][j];
    const next = old + eta * (xi * xj - 0.5 * (xi * xi + xj * xj) * old);
    if (!Number.isFinite(next)) throw new Error('Non-finite Oja weight update');
    weights[i][j] = next;
    weights[j][i] = next;
  }
}

export function adaptReservoir(initialWeights, input, trainSeeds, config = R001_2_CONFIG) {
  const weights = cloneMatrix(initialWeights);
  const edges = [];
  const originalMask = weights.map(row => row.map(value => value !== 0));
  for (let i = 0; i < config.cells; i++) {
    for (let j = i + 1; j < config.cells; j++) {
      if (originalMask[i][j]) edges.push([i, j]);
    }
  }
  const started = performance.now();
  let maxAbsState = 0;
  let saturatedStates = 0;
  let nonFiniteStates = 0;
  let stateCount = 0;
  for (const sequenceSeed of trainSeeds) {
    const bits = sequence(sequenceSeed, config.sequenceLength);
    let state = Array(config.cells).fill(0);
    for (const bit of bits) {
      const signal = bit * 2 - 1;
      const next = Array(config.cells);
      for (let i = 0; i < config.cells; i++) {
        let activation = input[i] * signal;
        const row = weights[i];
        for (let j = 0; j < config.cells; j++) activation += row[j] * state[j];
        const candidate = Math.tanh(activation);
        const value = (1 - config.leak) * state[i] + config.leak * candidate;
        if (!Number.isFinite(value)) { nonFiniteStates++; throw new Error('Non-finite state during adaptation'); }
        next[i] = value;
        maxAbsState = Math.max(maxAbsState, Math.abs(value));
        if (Math.abs(value) >= 0.99) saturatedStates++;
        stateCount++;
      }
      state = next;
      // The update uses the just-computed state and never sees a target/label.
      applyOjaUpdate(weights, state, edges);
    }
  }
  const adaptationMs = Number((performance.now() - started).toFixed(3));
  let changedEdges = 0, squaredDelta = 0, maxAbsDelta = 0;
  for (const [i, j] of edges) {
    const delta = weights[i][j] - initialWeights[i][j];
    if (delta !== 0) changedEdges++;
    squaredDelta += 2 * delta * delta;
    maxAbsDelta = Math.max(maxAbsDelta, Math.abs(delta));
  }
  const preScale = matrixRadius(weights);
  const scaling = scaleToRadius(weights, config.targetSpectralRadius);
  let postScaleSquaredDelta = 0, postScaleMaxAbsDelta = 0;
  for (const [i, j] of edges) {
    const delta = weights[i][j] - initialWeights[i][j];
    postScaleSquaredDelta += 2 * delta * delta;
    postScaleMaxAbsDelta = Math.max(postScaleMaxAbsDelta, Math.abs(delta));
  }
  let maskPreserved = true, symmetryPreserved = true;
  for (let i = 0; i < config.cells; i++) {
    for (let j = 0; j < config.cells; j++) {
      if ((weights[i][j] !== 0) !== originalMask[i][j]) maskPreserved = false;
      if (weights[i][j] !== weights[j][i]) symmetryPreserved = false;
      if (!Number.isFinite(weights[i][j])) throw new Error('Non-finite adapted weight');
    }
  }
  if (!maskPreserved || !symmetryPreserved) throw new Error('Adaptation changed matrix mask or symmetry');
  return {
    weights,
    diagnostics: {
      edgeCount: edges.length, changedEdges,
      weightDeltaFrobenius: Math.sqrt(squaredDelta),
      maxAbsWeightDelta: maxAbsDelta,
      postScaleWeightDeltaFrobenius: Math.sqrt(postScaleSquaredDelta),
      postScaleMaxAbsWeightDelta: postScaleMaxAbsDelta,
      preScaleSpectralRadius: preScale,
      postScaleSpectralRadius: scaling.radiusAfter,
      scaleFactor: scaling.scaleFactor,
      maskPreserved, symmetryPreserved,
      maxAbsAdaptationState: maxAbsState,
      adaptationSaturationFraction: stateCount ? saturatedStates / stateCount : 0,
      adaptationNonFiniteStates: nonFiniteStates,
      adaptationStateCount: stateCount,
      adaptationMs
    }
  };
}

function collectArm(seed, reservoir, config) {
  const datasetSeeds = makeR0012DatasetSeeds(seed, config);
  const featureRows = [];
  const targets = Object.fromEntries(R001_2_DELAYS.map(delay => [delay, []]));
  const testRows = [];
  const testTargets = Object.fromEntries(R001_2_DELAYS.map(delay => [delay, []]));
  const persistenceTargets = Object.fromEntries(R001_2_DELAYS.map(delay => [delay, []]));
  let maxAbsState = 0, saturated = 0, stateCount = 0;
  const commonStart = config.washout + Math.max(...R001_2_DELAYS);

  const runSet = (seeds, isTraining) => {
    for (const sequenceSeed of seeds) {
      const bits = sequence(sequenceSeed, config.sequenceLength);
      let state = Array(config.cells).fill(0);
      for (let t = 0; t < bits.length; t++) {
        const signal = bits[t] * 2 - 1;
        const next = Array(config.cells);
        for (let i = 0; i < config.cells; i++) {
          let activation = reservoir.input[i] * signal;
          const row = reservoir.weights[i];
          for (let j = 0; j < config.cells; j++) activation += row[j] * state[j];
          const candidate = Math.tanh(activation);
          const value = (1 - config.leak) * state[i] + config.leak * candidate;
          if (!Number.isFinite(value)) throw new Error('Non-finite state during feature collection');
          next[i] = value;
          maxAbsState = Math.max(maxAbsState, Math.abs(value));
          if (Math.abs(value) >= 0.99) saturated++;
          stateCount++;
        }
        state = next;
        if (t >= commonStart) {
          const features = [1, ...state];
          (isTraining ? featureRows : testRows).push(features);
          for (const delay of R001_2_DELAYS) {
            (isTraining ? targets : testTargets)[delay].push(bits[t - delay]);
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
    stability: {
      maxAbsState,
      saturationFraction: stateCount ? saturated / stateCount : 0,
      nonFiniteStates: 0
    }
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
    if (Math.abs(a[pivot][col]) < 1e-12) throw new Error('Singular R002 readout matrix');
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
    let correct = 0, baselineCorrect = 0;
    for (let sample = 0; sample < arm.testRows.length; sample++) {
      const prediction = arm.testRows[sample].reduce((sum, value, i) => sum + value * weights[i], 0) >= 0.5 ? 1 : 0;
      if (prediction === arm.testTargets[delay][sample]) correct++;
      if (arm.persistenceTargets[delay][sample] === arm.testTargets[delay][sample]) baselineCorrect++;
    }
    results[delay] = {
      accuracy: correct / arm.testRows.length,
      persistenceAccuracy: baselineCorrect / arm.testRows.length,
      trainSamples: arm.featureRows.length,
      testSamples: arm.testRows.length
    };
  }
  return results;
}

function summarize(values) {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return { mean, sampleStdDev: Math.sqrt(variance) };
}

export function runR002Seed(seed, config = R001_2_CONFIG) {
  if (!Number.isInteger(seed) || seed < 63 || seed > 72) {
    throw new Error('R002 seed must be in the approved range 63–72');
  }
  const initial = buildR0012Reservoir(seed, config);
  const datasetSeeds = makeR0012DatasetSeeds(seed, config);
  const adapted = adaptReservoir(initial.weights, initial.input, datasetSeeds.train, config);

  const fixedStarted = performance.now();
  const fixedArm = collectArm(seed, { input: initial.input, weights: initial.weights }, config);
  const fixedScores = fitReadouts(fixedArm, config);
  const fixedMs = Number((performance.now() - fixedStarted).toFixed(3));

  const adaptiveStarted = performance.now();
  const adaptiveArm = collectArm(seed, { input: initial.input, weights: adapted.weights }, config);
  const adaptiveScores = fitReadouts(adaptiveArm, config);
  const adaptiveMs = Number((performance.now() - adaptiveStarted).toFixed(3));

  const byDelay = {};
  for (const delay of R001_2_DELAYS) {
    const fixed = fixedScores[delay], adaptive = adaptiveScores[delay];
    byDelay[delay] = {
      fixedAccuracy: round(fixed.accuracy),
      adaptiveAccuracy: round(adaptive.accuracy),
      adaptiveMinusFixed: round(adaptive.accuracy - fixed.accuracy),
      persistenceBaselineAccuracy: round(fixed.persistenceAccuracy),
      fixedTrainSamples: fixed.trainSamples, adaptiveTrainSamples: adaptive.trainSamples,
      fixedTestSamples: fixed.testSamples, adaptiveTestSamples: adaptive.testSamples
    };
  }
  return {
    seed,
    initialSpectralRadius: initial.measuredSpectralRadius,
    adaptiveDiagnostics: adapted.diagnostics,
    stability: { fixed: fixedArm.stability, adaptive: adaptiveArm.stability },
    executionMs: { fixedFeatureAndReadout: fixedMs, adaptiveFeatureAndReadout: adaptiveMs },
    byDelay
  };
}

export function runR002(seeds = R002_SEEDS, config = R001_2_CONFIG) {
  if (!Array.isArray(seeds) || seeds.length !== 10 || new Set(seeds).size !== 10 ||
      seeds.some(seed => !Number.isInteger(seed) || seed < 63 || seed > 72)) {
    throw new Error('R002 requires the ten approved fresh seeds 63–72 exactly once');
  }
  const perSeed = seeds.map(seed => runR002Seed(seed, config));
  const summaryByDelay = {};
  for (const delay of R001_2_DELAYS) {
    const rows = perSeed.map(result => result.byDelay[delay]);
    const fixed = summarize(rows.map(row => row.fixedAccuracy));
    const adaptive = summarize(rows.map(row => row.adaptiveAccuracy));
    const paired = summarize(rows.map(row => row.adaptiveMinusFixed));
    const persistence = summarize(rows.map(row => row.persistenceBaselineAccuracy));
    summaryByDelay[delay] = {
      fixedAccuracy: { mean: round(fixed.mean), sampleStdDev: round(fixed.sampleStdDev) },
      adaptiveAccuracy: { mean: round(adaptive.mean), sampleStdDev: round(adaptive.sampleStdDev) },
      adaptiveMinusFixed: { mean: round(paired.mean), sampleStdDev: round(paired.sampleStdDev) },
      persistenceBaselineAccuracy: { mean: round(persistence.mean), sampleStdDev: round(persistence.sampleStdDev) },
      seedsAdaptiveBeatsFixed: rows.filter(row => row.adaptiveMinusFixed > 0).length
    };
  }
  const primary = perSeed.map(result => result.byDelay[5].adaptiveMinusFixed);
  const primarySummary = summarize(primary);
  const margin = R002_T_CRITICAL_95_DF9 * primarySummary.sampleStdDev / Math.sqrt(primary.length);
  const ci = { lower: round(primarySummary.mean - margin), upper: round(primarySummary.mean + margin) };
  return {
    experiment: 'R002-Oja-adaptive-vs-fixed-reservoir',
    status: 'completed',
    protocol: {
      seeds: [...seeds], delays: [...R001_2_DELAYS], config: { ...config },
      learningRule: 'symmetric local Oja-style recurrent-edge update',
      learningRate: R002_LEARNING_RATE,
      update: 'w_ij += eta * (x_i*x_j - 0.5*(x_i*x_i + x_j*x_j)*w_ij); mirror to w_ji',
      adaptation: 'training inputs only; reset state per training sequence; retain weights between sequences; post-adaptation rescale; freeze before readout replay and test',
      arms: ['unchanged R001.2 fixed reservoir', 'same-initialization Oja-adapted reservoir'],
      sameInitialMatrixInputProjectionAndSequences: true,
      trainSequences: config.trainSequences, testSequences: config.testSequences,
      commonUsableStepsPerSequence: config.sequenceLength - config.washout - Math.max(...R001_2_DELAYS),
      trainSamplesPerDelayPerSeed: (config.sequenceLength - config.washout - Math.max(...R001_2_DELAYS)) * config.trainSequences,
      testSamplesPerDelayPerSeed: (config.sequenceLength - config.washout - Math.max(...R001_2_DELAYS)) * config.testSequences,
      readout: 'ridge regression lambda 0.01; one readout per arm and delay',
      primaryEndpoint: 'paired adaptive-minus-fixed test accuracy at delay 5',
      confidenceInterval: 'two-sided 95% Student-t interval across ten seed-level paired differences (df=9)',
      noTestSetTuning: true
    },
    perSeed, summaryByDelay,
    primaryDecision: {
      delay: 5, pairedDifferences: primary.map(round),
      meanAdaptiveMinusFixed: round(primarySummary.mean),
      sampleStdDev: round(primarySummary.sampleStdDev),
      confidenceInterval95: ci,
      decision: ci.lower > 0 ? 'improvement-supported' : ci.upper < 0 ? 'evidence-of-harm' : 'inconclusive'
    },
    interpretation: 'Synthetic delayed-bit recall only. Seed is the replication unit; time steps within sequences are correlated. No claim of semantic learning or general intelligence.'
  };
}

async function main() {
  const output = process.argv[2] ? resolve(process.argv[2]) :
    resolve(dirname(fileURLToPath(import.meta.url)), 'results/r002-adaptive-vs-fixed.json');
  const result = runR002();
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
  console.log('Artifact:', output);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
