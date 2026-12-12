import { createHash } from 'node:crypto';
import { openSync, closeSync, writeFileSync, readFileSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { cpuUsage, memoryUsage } from 'node:process';
import { OnlineFeatureDiscovery, candidateFeatures } from './representation-discovery.mjs';
import { generateRows } from './representation-discovery-world.mjs';
import {
  fitConditionalForward, elasticNetAlphaMax
} from './clm-v012-selectors.mjs';
import { ClmV012SqliteStore } from './clm-v012-sqlite-store.mjs';
import { fitElasticNetActiveSet } from './clm-v013-active-set.mjs';

export const CLM_V013_CONFIRMATORY_INTERACTION_SEEDS = Object.freeze(Array.from({ length: 20 }, (_, i) => 6001 + i));
export const CLM_V013_CONFIRMATORY_NULL_SEEDS = Object.freeze(Array.from({ length: 20 }, (_, i) => 7001 + i));
const BASE = Object.freeze(Array.from({ length: 11 }, (_, i) => i));
const NONLINEAR = Object.freeze(Array.from({ length: 53 }, (_, i) => i + 11));
const V11_PENALTIES = Object.freeze([1, 2, 4, 8, 16]);
const T_CRITICAL_DF19 = 2.093024054;
const mean = xs => xs.reduce((sum, value) => sum + value, 0) / xs.length;
const sd = xs => Math.sqrt(xs.reduce((sum, value) => sum + (value - mean(xs)) ** 2, 0) / (xs.length - 1));
const mae = (predict, rows) => mean(rows.map(row => Math.abs(row.y - predict(row.x, row.action))));
const ci = xs => {
  const average = mean(xs), standardDeviation = sd(xs), half = T_CRITICAL_DF19 * standardDeviation / Math.sqrt(xs.length);
  return { n: xs.length, mean: average, sd: standardDeviation, ci95: [average - half, average + half] };
};
const paired = (left, right) => {
  if (left.length !== right.length || left.length !== 20) throw new Error('paired confirmatory comparisons require 20 aligned seeds');
  return ci(left.map((value, index) => right[index] - value));
};
const hashJson = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const isFiniteDeep = value => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isFiniteDeep);
  if (value && typeof value === 'object') return Object.values(value).every(isFiniteDeep);
  return true;
};

export function validateClmV013Freeze(freeze, expectedCalibrationCommit) {
  if (!freeze || freeze.experiment !== 'CLM v0.1.3 calibration-only configuration selection') throw new Error('invalid calibration result: unexpected experiment identifier');
  if (!freeze.freezeRecord || !freeze.selection?.candidateA?.selected || !freeze.selection?.candidateB?.selected) throw new Error('calibration output is missing frozen candidate selections');
  const sourceCommit = freeze.freezeRecord.sourceCommit;
  if (!/^[0-9a-f]{40}$/i.test(sourceCommit ?? '')) throw new Error('freeze record must contain a 40-character calibration sourceCommit');
  if (expectedCalibrationCommit && sourceCommit.toLowerCase() !== expectedCalibrationCommit.toLowerCase()) {
    throw new Error('calibration source commit does not match --freeze-commit');
  }
  const a = freeze.selection.candidateA.selected;
  const b = freeze.selection.candidateB.selected;
  if (!Number.isFinite(a.options?.kappa) || a.options.kappa <= 0) throw new Error('frozen Candidate A kappa is invalid');
  if (![0.25, 0.5, 0.75, 1].includes(b.options?.rho) ||
      !Number.isFinite(b.options?.alphaFraction) || b.options.alphaFraction < 1e-3 - 1e-12 ||
      b.options.alphaFraction > 1 + 1e-12) throw new Error('frozen Candidate B rho/alphaFraction is invalid');
  if (freeze.freezeRecord.protocolId !== 'CLM-V0.1.3-FRESH-VALIDATION-PROTOCOL') throw new Error('calibration freeze protocol identifier is missing or incorrect');
  const solver = freeze.freezeRecord.solver;
  if (!solver || solver.coefficientChangeTolerance !== 1e-7 || solver.kktTolerance !== 1e-7 || solver.maxIterations !== 20000 || solver.zeroCoefficientEpsilon !== 1e-10) throw new Error('calibration freeze solver tolerances do not match frozen v0.1.3 protocol');
  if (freeze.protocol?.trainingRowsPerSeed !== 740 || freeze.protocol?.calibrationBlocksPerSeed !== 5 ||
      freeze.protocol?.rowsPerCalibrationBlock !== 60 ||
      JSON.stringify(freeze.protocol?.seeds) !== JSON.stringify(Array.from({ length: 20 }, (_, i) => 5101 + i)) ||
      JSON.stringify(freeze.protocol?.solver) !== JSON.stringify(solver)) {
    throw new Error('calibration protocol metadata, fresh seed partition or solver settings do not match v0.1.3');
  }
  return {
    candidateA: { kappa: a.options.kappa },
    candidateB: { rho: b.options.rho, alphaFraction: b.options.alphaFraction },
    calibrationSourceCommit: sourceCommit.toLowerCase(),
    calibrationFreezeHash: hashJson(freeze.freezeRecord),
    solver: { coefficientChangeTolerance: 1e-7, kktTolerance: 1e-7, maxIterations: 20000, zeroCoefficientEpsilon: 1e-10 }
  };
}

function rng(seed) {
  let state = seed >>> 0;
  return () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
}
function shuffledRows(rows, seed) {
  const random = rng(seed), outcomes = rows.map(row => row.y);
  for (let i = outcomes.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [outcomes[i], outcomes[j]] = [outcomes[j], outcomes[i]];
  }
  return rows.map((row, index) => ({ ...row, y: outcomes[index] }));
}
function shuffledFeatures(seed, count) {
  const random = rng(seed), features = NONLINEAR.slice();
  for (let i = features.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [features[i], features[j]] = [features[j], features[i]];
  }
  return [...BASE, ...features.slice(0, count)];
}
function solve(matrix, vector) {
  const n = vector.length, a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-12) throw new Error('fixed-control regression is singular');
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = col; j <= n; j++) a[col][j] /= divisor;
    for (let row = 0; row < n; row++) if (row !== col) {
      const factor = a[row][col];
      for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j];
    }
  }
  const result = a.map(row => row[n]);
  if (!result.every(Number.isFinite)) throw new Error('fixed-control regression produced non-finite coefficients');
  return result;
}
function fitFixed(rows, indices) {
  const size = indices.length, gram = Array.from({ length: size }, () => Array(size).fill(0));
  const cross = Array(size).fill(0);
  for (const row of rows) {
    const full = candidateFeatures(row.x, row.action), f = indices.map(index => full[index]);
    for (let i = 0; i < size; i++) {
      cross[i] += f[i] * row.y;
      for (let j = 0; j < size; j++) gram[i][j] += f[i] * f[j];
    }
  }
  for (let i = 0; i < size; i++) gram[i][i] += 1e-8;
  const weights = solve(gram, cross);
  return { selected: indices.slice(), predict(x, action) {
    const full = candidateFeatures(x, action);
    return indices.reduce((sum, index, i) => sum + full[index] * weights[i], 0);
  } };
}
function fitV11(trainingRows, calibrationRows) {
  const candidates = V11_PENALTIES.map(penalty => {
    const model = new OnlineFeatureDiscovery({ selectionPenalty: penalty });
    for (const row of trainingRows) model.accumulate(row.x, row.action, row.y);
    model.refit();
    const errors = calibrationRows.map(row => Math.abs(row.y - model.predict(row.x, row.action)));
    return { penalty, errors, calibrationMae: mean(errors), featureCount: model.parameterCount };
  });
  const best = candidates.reduce((a, b) => b.calibrationMae < a.calibrationMae ? b : a);
  const se = sd(best.errors) / Math.sqrt(best.errors.length);
  const eligible = candidates.filter(item => item.calibrationMae <= best.calibrationMae + se);
  eligible.sort((a, b) => a.featureCount - b.featureCount || b.penalty - a.penalty);
  const chosen = eligible[0].penalty;
  const model = new OnlineFeatureDiscovery({ selectionPenalty: chosen });
  for (const row of [...trainingRows, ...calibrationRows]) model.accumulate(row.x, row.action, row.y);
  model.refit();
  return { model, penalty: chosen };
}
function fitFrozen(rows, config) {
  if (config.method === 'A') return fitConditionalForward(rows, { kappa: config.kappa });
  const alphaMax = elasticNetAlphaMax(rows, config.rho);
  return fitElasticNetActiveSet(rows, { rho: config.rho, alpha: alphaMax * config.alphaFraction,
    tolerance: config.solver?.coefficientChangeTolerance ?? 1e-7,
    kktTolerance: config.solver?.kktTolerance ?? 1e-7,
    maxIterations: config.solver?.maxIterations ?? 20000 });
}
function evaluateFrozen(rows, config, method) {
  const started = performance.now(), cpuBefore = cpuUsage(), heapBefore = memoryUsage().heapUsed;
  const model = fitFrozen(rows, { ...config, method });
  if (!isFiniteDeep(model.toJSON())) throw new Error(`non-finite ${method} model; confirmatory run stopped`);
  if (method === 'B' && !model.converged) throw new Error('elastic-net did not converge; confirmatory run stopped');
  const cpu = cpuUsage(cpuBefore);
  return {
    model,
    resources: {
      elapsedMs: performance.now() - started, cpuUserMicros: cpu.user, cpuSystemMicros: cpu.system,
      heapDeltaBytes: memoryUsage().heapUsed - heapBefore,
      solverIterations: model.iterations ?? 0, parameterCount: model.selected.length
    }
  };
}
function stabilityFor(method, config, trainingRows, calibrationBlocks, probeRows) {
  const models = calibrationBlocks.map((_, omitted) => {
    const rows = trainingRows.concat(...calibrationBlocks.filter((__, index) => index !== omitted));
    return fitFrozen(rows, { ...config, method });
  });
  const featureSets = models.map(model => model.selected.filter(index => index >= 11));
  const allFeatures = [...new Set(featureSets.flat())].sort((a, b) => a - b);
  const pairScores = [];
  for (let i = 0; i < featureSets.length; i++) for (let j = i + 1; j < featureSets.length; j++) {
    const left = new Set(featureSets[i]), right = new Set(featureSets[j]);
    const intersection = [...left].filter(value => right.has(value)).length;
    const union = new Set([...left, ...right]).size;
    pairScores.push(union === 0 ? 1 : intersection / union);
  }
  const ranges = probeRows.map(row => {
    const predictions = models.map(model => model.predict(row.x, row.action));
    return Math.max(...predictions) - Math.min(...predictions);
  });
  return {
    resamples: models.length,
    nonlinearSelectionFrequencies: allFeatures.map(feature => ({
      feature, selectedIn: featureSets.filter(set => set.includes(feature)).length,
      selectionRate: featureSets.filter(set => set.includes(feature)).length / featureSets.length
    })),
    meanPairwiseJaccard: mean(pairScores),
    meanPredictionRange: mean(ranges),
    maximumPredictionRange: Math.max(...ranges)
  };
}
function persistAndMeasure(model, trainingProbe) {
  const directory = mkdtempSync(join(tmpdir(), 'clm-v013-confirmatory-'));
  const database = join(directory, 'model.sqlite');
  try {
    const before = model.predict(trainingProbe.x, trainingProbe.action);
    const writer = new ClmV012SqliteStore(database);
    writer.save(model); writer.close();
    const reader = new ClmV012SqliteStore(database);
    const restored = reader.load();
    const after = restored.predict(trainingProbe.x, trainingProbe.action);
    if (!Object.is(before, after)) throw new Error('SQLite restart prediction mismatch');
    const update = restored.observe(trainingProbe.x, trainingProbe.action, trainingProbe.y);
    if (!Number.isFinite(update.prediction) || !Number.isFinite(restored.predict(trainingProbe.x, trainingProbe.action))) {
      throw new Error('SQLite-restored model could not continue learning');
    }
    const rawRowsRetained = Object.hasOwn(restored.toJSON(), 'rows') || Object.hasOwn(restored.toJSON().stats ?? {}, 'rows');
    if (rawRowsRetained) throw new Error('model persistence retained raw observation rows');
    reader.close();
    return { sqliteBytes: statSync(database).size, restartPredictionExact: true, continuedUpdate: true, rawRowsRetained };
  } finally { rmSync(directory, { recursive: true, force: true }); }
}
function aggregateNullRate(k, n) {
  const z = 1.96, p = k / n, d = 1 + z * z / n;
  const center = (p + z * z / (2 * n)) / d;
  const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}
function familyCounts(selected) {
  return {
    sensorPair: selected.filter(index => index >= 11 && index <= 46).length,
    sensorAction: selected.filter(index => index >= 47 && index <= 62).length,
    actionPair: selected.filter(index => index === 63).length
  };
}
function buildInteractionSeed(seed, configs) {
  const mapSeed = seed * 31 + 1;
  const trainingRows = [
    ...generateRows({ seed: seed * 31 + 2, mapSeed, count: 700, actionMode: 'isolated' }),
    ...generateRows({ seed: seed * 31 + 3, mapSeed, count: 40, actionMode: 'joint' })
  ];
  const calibrationBlocks = Array.from({ length: 5 }, (_, block) =>
    generateRows({ seed: seed * 31 + 4 + block, mapSeed, count: 60, actionMode: 'joint' }));
  const heldOut = generateRows({ seed: seed * 31 + 9, mapSeed, count: 500, actionMode: 'joint' });
  const calibrationRows = calibrationBlocks.flat(), finalRows = trainingRows.concat(calibrationRows);
  const linear = fitFixed(finalRows, BASE);
  const actionBlind = fitFixed(finalRows, Array.from({ length: 9 }, (_, i) => i));
  const v11 = fitV11(trainingRows, calibrationRows);
  const candidateA = evaluateFrozen(finalRows, configs.candidateA, 'A');
  const candidateB = evaluateFrozen(finalRows, configs.candidateB, 'B');
  const randomAIndices = shuffledFeatures(seed * 991 + 1, candidateA.model.selected.filter(i => i >= 11).length);
  const randomBIndices = shuffledFeatures(seed * 991 + 2, candidateB.model.selected.filter(i => i >= 11).length);
  const randomA = fitFixed(finalRows, randomAIndices), randomB = fitFixed(finalRows, randomBIndices);
  const shuffledTraining = shuffledRows(trainingRows, seed * 991 + 3);
  const shuffledA = evaluateFrozen(shuffledTraining.concat(calibrationRows), configs.candidateA, 'A');
  const shuffledB = evaluateFrozen(shuffledTraining.concat(calibrationRows), configs.candidateB, 'B');
  const score = predict => mae(predict, heldOut);
  const persistenceA = persistAndMeasure(candidateA.model, trainingRows[0]);
  const persistenceB = persistAndMeasure(candidateB.model, trainingRows[0]);
  const stabilityProbe = calibrationRows.map(({ x, action }) => ({ x, action }));
  const stabilityA = stabilityFor('A', configs.candidateA, trainingRows, calibrationBlocks, stabilityProbe);
  const stabilityB = stabilityFor('B', configs.candidateB, trainingRows, calibrationBlocks, stabilityProbe);
  const models = {
    candidateA: candidateA.model, candidateB: candidateB.model, linear, v11: v11.model,
    randomA, randomB, shuffledA: shuffledA.model, shuffledB: shuffledB.model, actionBlind
  };
  const metrics = Object.fromEntries(Object.entries(models).map(([name, model]) => [name, score((x, action) => model.predict(x, action))]));
  return {
    seed, heldOutRows: heldOut.length, heldOutMae: metrics,
    relativeImprovement: {
      candidateA: (metrics.linear - metrics.candidateA) / metrics.linear,
      candidateB: (metrics.linear - metrics.candidateB) / metrics.linear
    },
    selected: {
      candidateA: candidateA.model.selected, candidateB: candidateB.model.selected,
      v11: v11.model.selected, randomA: randomAIndices, randomB: randomBIndices,
      shuffledA: shuffledA.model.selected, shuffledB: shuffledB.model.selected
    },
    featureCounts: {
      candidateA: candidateA.model.selected.length, candidateB: candidateB.model.selected.length,
      v11: v11.model.selected.length, randomA: randomAIndices.length, randomB: randomBIndices.length,
      shuffledA: shuffledA.model.selected.length, shuffledB: shuffledB.model.selected.length
    },
    featureFamilies: { candidateA: familyCounts(candidateA.model.selected), candidateB: familyCounts(candidateB.model.selected) },
    stability: { candidateA: stabilityA, candidateB: stabilityB },
    resources: {
      candidateA: { ...candidateA.resources, persistence: persistenceA },
      candidateB: { ...candidateB.resources, persistence: persistenceB }
    },
    solver: {
      candidateA: { finite: isFiniteDeep(candidateA.model.toJSON()), rejectedCandidates: candidateA.model.rejectedCandidates.length, maxPivotRatio: candidateA.model.maxPivotRatio },
      candidateB: { finite: isFiniteDeep(candidateB.model.toJSON()), converged: candidateB.model.converged, iterations: candidateB.model.iterations }
    },
    retainedObservationRows: { candidateA: Object.hasOwn(candidateA.model.toJSON(), 'rows'), candidateB: Object.hasOwn(candidateB.model.toJSON(), 'rows') }
  };
}
function buildNullSeed(seed, configs) {
  const mapSeed = seed * 31 + 101;
  const trainingRows = [
    ...generateRows({ seed: seed * 31 + 102, mapSeed, count: 700, gamma: 0, actionMode: 'isolated' }),
    ...generateRows({ seed: seed * 31 + 103, mapSeed, count: 40, gamma: 0, actionMode: 'joint' })
  ];
  const calibrationBlocks = Array.from({ length: 5 }, (_, block) =>
    generateRows({ seed: seed * 31 + 104 + block, mapSeed, count: 60, gamma: 0, actionMode: 'joint' }));
  const heldOut = generateRows({ seed: seed * 31 + 109, mapSeed, count: 300, gamma: 0, actionMode: 'joint' });
  const rows = trainingRows.concat(...calibrationBlocks);
  const linear = fitFixed(rows, BASE);
  const candidateA = fitFrozen(rows, { ...configs.candidateA, method: 'A' });
  const candidateB = fitFrozen(rows, { ...configs.candidateB, method: 'B' });
  if (!isFiniteDeep(candidateA.toJSON()) || !isFiniteDeep(candidateB.toJSON())) throw new Error('non-finite null-world model; confirmatory run stopped');
  if (!candidateB.converged) throw new Error('null-world elastic-net did not converge; confirmatory run stopped');
  const maeLinear = mae((x, action) => linear.predict(x, action), heldOut);
  const maeA = mae((x, action) => candidateA.predict(x, action), heldOut);
  const maeB = mae((x, action) => candidateB.predict(x, action), heldOut);
  return {
    seed, heldOutRows: heldOut.length,
    candidateA: { mae: maeA, selected: candidateA.selected, nonlinearSelected: candidateA.selected.some(index => index >= 11), featureCount: candidateA.selected.length },
    candidateB: { mae: maeB, selected: candidateB.selected, nonlinearSelected: candidateB.selected.some(index => index >= 11), featureCount: candidateB.selected.length },
    linearMae: maeLinear,
    relativeMaeDegradation: {
      candidateA: (maeA - maeLinear) / Math.max(1e-12, maeLinear),
      candidateB: (maeB - maeLinear) / Math.max(1e-12, maeLinear)
    },
    solver: {
      candidateA: { finite: isFiniteDeep(candidateA.toJSON()), rejectedCandidates: candidateA.rejectedCandidates.length, maxPivotRatio: candidateA.maxPivotRatio },
      candidateB: { finite: isFiniteDeep(candidateB.toJSON()), converged: candidateB.converged, iterations: candidateB.iterations }
    }
  };
}

export function evaluateClmV013Confirmatory(freeze, { expectedCalibrationCommit } = {}) {
  const configs = validateClmV013Freeze(freeze, expectedCalibrationCommit);
  configs.candidateB.solver = configs.solver;
  const interaction = CLM_V013_CONFIRMATORY_INTERACTION_SEEDS.map(seed => buildInteractionSeed(seed, configs));
  const nullWorld = CLM_V013_CONFIRMATORY_NULL_SEEDS.map(seed => buildNullSeed(seed, configs));
  const metrics = name => interaction.map(row => row.heldOutMae[name]);
  const comparisons = {};
  for (const candidate of ['candidateA', 'candidateB']) {
    comparisons[candidate] = {
      vsLinearAbsoluteImprovement: paired(metrics(candidate), metrics('linear')),
      vsRandomFeature: paired(metrics(candidate), metrics(candidate === 'candidateA' ? 'randomA' : 'randomB')),
      vsShuffledOutcome: paired(metrics(candidate), metrics(candidate === 'candidateA' ? 'shuffledA' : 'shuffledB')),
      vsV011: paired(metrics(candidate), metrics('v11'))
    };
  }
  const median = values => {
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted.length % 2 ? sorted[9] : (sorted[9] + sorted[10]) / 2;
  };
  const featureCountSummaries = {};
  for (const candidate of ['candidateA', 'candidateB']) {
    const counts = interaction.map(row => row.featureCounts[candidate]);
    featureCountSummaries[candidate] = { mean: mean(counts), sd: sd(counts), median: median(counts), min: Math.min(...counts), max: Math.max(...counts) };
  }
  const featureSelectionFrequencies = {};
  for (const candidate of ['candidateA', 'candidateB']) {
    const selected = interaction.flatMap(row => row.selected[candidate].filter(index => index >= 11));
    featureSelectionFrequencies[candidate] = NONLINEAR.map(feature => ({
      feature, selectedIn: interaction.filter(row => row.selected[candidate].includes(feature)).length,
      selectionRate: interaction.filter(row => row.selected[candidate].includes(feature)).length / 20
    })).filter(item => item.selectedIn > 0);
  }
  const featureFamilyAggregates = {};
  for (const candidate of ['candidateA', 'candidateB']) {
    featureFamilyAggregates[candidate] = {};
    for (const family of ['sensorPair', 'sensorAction', 'actionPair']) {
      const counts = interaction.map(row => row.featureFamilies[candidate][family]);
      featureFamilyAggregates[candidate][family] = {
        meanSelected: mean(counts), selectionRate: counts.filter(count => count > 0).length / 20,
        totalSelectedAcrossSeeds: counts.reduce((sum, count) => sum + count, 0)
      };
    }
  }
  const candidateAcceptance = candidate => {
    const candidateMae = mean(metrics(candidate)), linearMae = mean(metrics('linear'));
    const improvements = interaction.map(row => row.relativeImprovement[candidate]);
    const counts = interaction.map(row => row.featureCounts[candidate]);
    const controlNames = candidate === 'candidateA' ? ['randomA', 'shuffledA'] : ['randomB', 'shuffledB'];
    const controlPass = controlNames.every(name => comparisons[candidate][name === 'randomA' || name === 'randomB' ? 'vsRandomFeature' : 'vsShuffledOutcome'].ci95[0] > 0);
    const absolute = comparisons[candidate].vsLinearAbsoluteImprovement;
    return {
      meanRelativeImprovement: (linearMae - candidateMae) / linearMae,
      improvesLinearByAtLeast20Percent: (linearMae - candidateMae) / linearMae >= 0.20 && absolute.ci95[0] > 0,
      beatsRandomAndShuffledControls: controlPass,
      medianFeatureCount: median(counts),
      compactnessMedianAtMost12: median(counts) <= 12,
      hardFeatureCapAtMost16: counts.every(count => count <= 16),
      persistenceExactRestartAndContinuedUpdate: interaction.every(row => row.resources[candidate].persistence.restartPredictionExact && row.resources[candidate].persistence.continuedUpdate),
      finiteAndConverged: interaction.every(row => row.solver[candidate].finite && (candidate !== 'candidateB' || row.solver[candidate].converged)),
      noRawObservationRows: interaction.every(row => !row.retainedObservationRows[candidate])
    };
  };
  const nullSummary = {};
  for (const candidate of ['candidateA', 'candidateB']) {
    const selected = nullWorld.filter(row => row[candidate].nonlinearSelected).length;
    const degradations = nullWorld.map(row => row.relativeMaeDegradation[candidate]);
    nullSummary[candidate] = {
      falseNonlinearSelections: selected, falseSelectionRate: selected / 20,
      wilson95: aggregateNullRate(selected, 20),
      meanRelativeMaeDegradation: mean(degradations), relativeMaeDegradationCI95: ci(degradations).ci95,
      falseSelectionGateAtMostOneOf20: selected <= 1,
      nullMaeDegradationUpperBoundAtMost5Percent: ci(degradations).ci95[1] <= 0.05
    };
  }
  const aggregate = {};
  for (const name of ['candidateA', 'candidateB', 'linear', 'v11', 'randomA', 'randomB', 'shuffledA', 'shuffledB', 'actionBlind']) {
    aggregate[name] = ci(metrics(name));
  }
  return {
    experiment: 'CLM v0.1.3 confirmatory evaluation',
    status: 'single confirmatory evaluation; no configuration selection or threshold tuning performed',
    freeze: configs,
    runtime: { node: process.version, platform: process.platform, architecture: process.arch, confidenceInterval: 'paired seed-level Student t interval, df=19, t*=2.093024054' },
    protocol: {
      interactionSeeds: CLM_V013_CONFIRMATORY_INTERACTION_SEEDS,
      nullSeeds: CLM_V013_CONFIRMATORY_NULL_SEEDS,
      interactionRows: { training: 740, calibrationBlocks: 5, rowsPerBlock: 60, heldOut: 500 },
      nullRows: { training: 740, calibrationBlocks: 5, rowsPerBlock: 60, heldOut: 300 },
      frozenCandidates: configs, controls: ['linear: fixed features 0-10', 'frozen-v0.1.1: original selector with calibration-only penalty choice', 'random-feature: same nonlinear feature count as each candidate', 'shuffled-outcome: deterministic permutation of training outcomes only; calibration outcomes remain in the final fit', 'action-blind: fixed features 0-8 only']
    },
    aggregates: aggregate,
    featureCountSummaries,
    featureSelectionFrequencies,
    featureFamilyAggregates,
    pairedComparisons: comparisons,
    acceptance: { candidateA: candidateAcceptance('candidateA'), candidateB: candidateAcceptance('candidateB') },
    nullWorld: nullSummary,
    perSeedInteraction: interaction,
    perSeedNull: nullWorld
  };
}

/**
 * Fail-closed one-shot runner. The .started marker is created with O_EXCL
 * before any confirmatory seed is generated; even an interrupted run cannot
 * silently be repeated at the same output path.
 */
export function runClmV013ConfirmatoryOnce({ freezePath, outputPath, expectedCalibrationCommit }) {
  if (!freezePath || !outputPath) throw new Error('usage requires --freeze and --output');
  const freeze = JSON.parse(readFileSync(resolve(freezePath), 'utf8'));
  validateClmV013Freeze(freeze, expectedCalibrationCommit);
  const target = resolve(outputPath);
  const marker = join(dirname(fileURLToPath(import.meta.url)), '..', '.clm-v013-confirmatory-run.started');
  let descriptor;
  try { descriptor = openSync(marker, 'wx', 0o600); }
  catch { throw new Error(`confirmatory run already reserved or completed for output path: ${target}`); }
  try {
    writeFileSync(descriptor, JSON.stringify({
      status: 'started', startedAt: new Date().toISOString(),
      freezeHash: hashJson(freeze.freezeRecord), expectedCalibrationCommit
    }, null, 2));
  } finally { closeSync(descriptor); }
  const outputReservation = openSync(target, 'wx', 0o600);
  closeSync(outputReservation);
  const result = evaluateClmV013Confirmatory(freeze, { expectedCalibrationCommit });
  result.execution = {
    startedMarker: marker, outputPath: target, completedAt: new Date().toISOString(),
    freezeFileSha256: createHash('sha256').update(readFileSync(resolve(freezePath))).digest('hex')
  };
  writeFileSync(target, JSON.stringify(result, null, 2), { flag: 'w' });
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const value = flag => { const index = args.indexOf(flag); return index >= 0 ? args[index + 1] : undefined; };
  const result = runClmV013ConfirmatoryOnce({
    freezePath: value('--freeze'), outputPath: value('--output'),
    expectedCalibrationCommit: value('--freeze-commit')
  });
  console.log(JSON.stringify({ experiment: result.experiment, outputPath: result.execution.outputPath, acceptance: result.acceptance, nullWorld: result.nullWorld }, null, 2));
}
