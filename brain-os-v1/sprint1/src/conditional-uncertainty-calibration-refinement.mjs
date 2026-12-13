import { ACTIONS, createEpisode, createRandom, observeWorld, transitionWorld } from "./world.mjs";
import { collectMultiStepValueExperience, MultiStepActionValueModel } from "./multi-step-action-value.mjs";
import { FrozenGoalRelativeModel } from "./goal-relative-production-comparison.mjs";

const REGIONS = ["near", "middle", "far"];
const mean = xs => xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null;
const d2 = (a, b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);
const distance = (a, b) => Math.sqrt(d2(a, b));
const regionOf = (z, goal) => {
  const radius = distance(z, goal);
  return radius < 0.5 ? "near" : radius < 1 ? "middle" : "far";
};
const cellKey = (action, region) => String(action) + "|" + String(region);
const quantile = (xs, p) => {
  if (!xs.length) return null;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((sorted.length + 1) * p) - 1))];
};

function solve(matrix, vector) {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-10) throw new Error("singular E1.2.1 affine alignment system");
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = col; j <= n; j++) a[col][j] /= divisor;
    for (let row = 0; row < n; row++) if (row !== col) {
      const factor = a[row][col];
      for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map(row => row[n]);
}

function fitAffine(pairs) {
  const p = 3;
  const xtx = Array.from({ length: p }, () => Array(p).fill(0));
  const xty = [Array(p).fill(0), Array(p).fill(0)];
  for (const pair of pairs) {
    const x = [1, ...pair.alternate];
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < p; j++) xtx[i][j] += x[i] * x[j];
      for (let output = 0; output < 2; output++) xty[output][i] += x[i] * pair.base[output];
    }
  }
  for (let i = 1; i < p; i++) xtx[i][i] += 1e-8;
  const beta = xty.map(y => solve(xtx, y));
  return z => [0, 1].map(output => beta[output][0] + beta[output][1] * z[0] + beta[output][2] * z[1]);
}

function collectAlignmentPairs(agent, seeds, steps = 80) {
  const pairs = [];
  for (const seed of seeds) {
    const base = createEpisode(seed, { sensorVariant: "base" });
    const alternate = createEpisode(seed, { sensorVariant: "alternate" });
    const rng = createRandom(seed ^ 0x61c88647);
    for (let step = 0; step < steps; step++) {
      pairs.push({
        base: agent.encode(base.observe()),
        alternate: agent.encode(alternate.observe())
      });
      const action = ACTIONS[Math.floor(rng() * ACTIONS.length)];
      base.step(action);
      alternate.step(action);
    }
  }
  return pairs;
}

function makeRegionPool(agent, goal, region, count, seed) {
  const rng = createRandom(seed);
  const states = [];
  let episodes = 0;
  const maxEpisodes = Math.max(1000, count * 100);
  while (states.length < count && episodes < maxEpisodes) {
    episodes++;
    let hidden = [rng() * 1.4 - 0.7, rng() * 1.4 - 0.7];
    for (let step = 0; step < 80 && states.length < count; step++) {
      const z = agent.encode(observeWorld(hidden, "base"));
      if (regionOf(z, goal) === region) states.push([...hidden]);
      const action = ACTIONS[Math.floor(rng() * ACTIONS.length)];
      hidden = transitionWorld(hidden, action);
    }
  }
  if (states.length !== count) {
    throw new Error(`E1.2.1 could collect only ${states.length}/${count} reachable states for ${region} after ${episodes} exploratory episodes`);
  }
  return states;
}

function collectCellRollouts(agent, { states, action, region, seedBase, align, goal, horizon, gamma }) {
  return states.map((initialState, index) => {
    const seed = seedBase + index;
    const rng = createRandom(seed ^ 0x9e3779b9);
    let hidden = [...initialState];
    let value = 0;
    let discount = 1;
    let z = align(agent.encode(observeWorld(hidden, "alternate")));
    for (let step = 0; step < horizon; step++) {
      const before = distance(agent.encode(observeWorld(hidden, "base")), goal);
      const selectedAction = step === 0 ? action : ACTIONS[Math.floor(rng() * ACTIONS.length)];
      hidden = transitionWorld(hidden, selectedAction);
      const after = distance(agent.encode(observeWorld(hidden, "base")), goal);
      value += discount * (before - after);
      discount *= gamma;
    }
    return { z, action, region, value, seed };
  });
}

function collectStratifiedPartition(agent, { countPerCell, seedBase, align, goal, horizon, gamma }) {
  const rows = [];
  const pools = Object.fromEntries(REGIONS.map((region, i) => [
    region, makeRegionPool(agent, goal, region, countPerCell, seedBase + 100000 + i * 10000)
  ]));
  ACTIONS.forEach((action, actionIndex) => {
    REGIONS.forEach((region, regionIndex) => {
      rows.push(...collectCellRollouts(agent, {
        states: pools[region],
        action,
        region,
        seedBase: seedBase + actionIndex * 10000000 + regionIndex * 1000000,
        align,
        goal,
        horizon,
        gamma
      }));
    });
  });
  return rows;
}

function wilsonInterval(successes, total, z = 1.959963984540054) {
  if (!total) return [null, null];
  const p = successes / total;
  const z2 = z * z;
  const denominator = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denominator;
  const half = z * Math.sqrt((p * (1 - p) / total) + z2 / (4 * total * total)) / denominator;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}

function classifyCoverage(coverage, interval, lower = 0.87, upper = 0.93) {
  if (interval[0] >= lower && interval[1] <= upper) return "pass";
  if (interval[0] > upper) return "confirmed-over-coverage";
  if (interval[1] < lower) return "confirmed-under-coverage";
  if (coverage > upper) return "possible-over-coverage";
  if (coverage < lower) return "possible-under-coverage";
  return "inconclusive";
}

function calibrationRecords(model, rows, goal) {
  const byCell = Object.fromEntries(ACTIONS.flatMap(action => REGIONS.map(region => [cellKey(action, region), []])));
  for (const row of rows) {
    const estimate = model.estimate(row.z, row.action, goal);
    if (!estimate.supported || !Number.isFinite(estimate.standardError)) continue;
    byCell[cellKey(row.action, row.region)].push({
      ratio: Math.abs(row.value - estimate.mean) / Math.max(estimate.standardError, 1e-8),
      standardError: estimate.standardError
    });
  }
  return byCell;
}

function fitCellCalibration(records, { targetCoverage, minCalibrationSamples, requestedSamplesPerCell }) {
  const all = Object.values(records).flat();
  if (!all.length) throw new Error("E1.2.1 has no supported calibration records");
  const pooledMultiplier = quantile(all.map(record => record.ratio), targetCoverage);
  const cells = {};
  for (const action of ACTIONS) for (const region of REGIONS) {
    const key = cellKey(action, region);
    const group = records[key];
    const cellSpecific = group.length >= minCalibrationSamples;
    cells[key] = {
      samples: group.length,
      requestedSamples: requestedSamplesPerCell,
      supportRate: group.length / Math.max(1, requestedSamplesPerCell),
      source: cellSpecific ? "action-region" : "pooled",
      multiplier: cellSpecific ? quantile(group.map(record => record.ratio), targetCoverage) : pooledMultiplier
    };
  }
  return {
    targetCoverage,
    minCalibrationSamples,
    pooledMultiplier,
    cells,
    supportedCalibrationSamples: all.length,
    fallbackCells: Object.values(cells).filter(cell => cell.source === "pooled").length
  };
}

function evaluate(model, rows, goal, calibration, { minTestSamples, requestedSamplesPerCell }) {
  const grouped = Object.fromEntries(ACTIONS.flatMap(action => REGIONS.map(region => [cellKey(action, region), []])));
  for (const row of rows) {
    const estimate = model.estimate(row.z, row.action, goal);
    if (!estimate.supported || !Number.isFinite(estimate.standardError)) continue;
    const cell = calibration.cells[cellKey(row.action, row.region)];
    const error = Math.abs(row.value - estimate.mean);
    const halfWidth = cell.multiplier * estimate.standardError;
    const pooledHalfWidth = calibration.pooledMultiplier * estimate.standardError;
    grouped[cellKey(row.action, row.region)].push({
      covered: error <= halfWidth,
      width: 2 * halfWidth,
      pooledWidth: 2 * pooledHalfWidth,
      absError: error
    });
  }

  const cells = {};
  const all = [];
  for (const action of ACTIONS) for (const region of REGIONS) {
    const key = cellKey(action, region);
    const group = grouped[key];
    all.push(...group);
    const covered = group.filter(item => item.covered).length;
    const coverage = group.length ? covered / group.length : null;
    const interval95 = wilsonInterval(covered, group.length);
    cells[key] = {
      calibrationSamples: calibration.cells[key].samples,
      calibrationRequestedSamples: calibration.cells[key].requestedSamples,
      calibrationSupportRate: calibration.cells[key].supportRate,
      calibrationSource: calibration.cells[key].source,
      testSupportedSamples: group.length,
      testRequestedSamples: requestedSamplesPerCell,
      testSupportRate: group.length / Math.max(1, requestedSamplesPerCell),
      coverage,
      coverageWilson95: interval95,
      coverageStatus: group.length >= minTestSamples
        ? classifyCoverage(coverage, interval95)
        : "underpowered",
      meanIntervalWidth: mean(group.map(item => item.width)),
      pooledOnlyMeanIntervalWidth: mean(group.map(item => item.pooledWidth)),
      meanAbsoluteError: mean(group.map(item => item.absError)),
      multiplier: calibration.cells[key].multiplier
    };
  }
  const covered = all.filter(item => item.covered).length;
  const aggregateCoverage = all.length ? covered / all.length : null;
  const aggregateInterval = wilsonInterval(covered, all.length);
  const conditionalWidth = mean(all.map(item => item.width));
  const pooledWidth = mean(all.map(item => item.pooledWidth));
  return {
    supportedSamples: all.length,
    requestedSamples: rows.length,
    supportRate: all.length / Math.max(1, rows.length),
    aggregate: {
      coverage: aggregateCoverage,
      coverageWilson95: aggregateInterval,
      coverageStatus: classifyCoverage(aggregateCoverage, aggregateInterval),
      meanIntervalWidth: conditionalWidth,
      pooledOnlyMeanIntervalWidth: pooledWidth,
      conditionalToPooledWidthRatio: conditionalWidth / Math.max(pooledWidth ?? 0, 1e-12)
    },
    byActionRegion: cells
  };
}

function gates(result, { minTestSamples, minCalibrationSamples }) {
  const cells = Object.values(result.byActionRegion);
  return {
    allCellsAdequatelyCalibrated: cells.every(cell =>
      cell.calibrationSamples >= minCalibrationSamples && cell.calibrationSupportRate >= 0.95),
    allCellsCalibrationSupportAtLeast95Percent: cells.every(cell => cell.calibrationSupportRate >= 0.95),
    allCellsAdequatelyTested: cells.every(cell => cell.testSupportedSamples >= minTestSamples),
    allCellsTestSupportAtLeast95Percent: cells.every(cell => cell.testSupportRate >= 0.95),
    allCellConfidenceIntervalsWithinTarget: cells.every(cell => cell.coverageStatus === "pass"),
    aggregateConfidenceIntervalWithinTarget: result.aggregate.coverageStatus === "pass",
    supportRateAtLeast95Percent: result.supportRate >= 0.95,
    noIndiscriminateWidening: result.aggregate.conditionalToPooledWidthRatio <= 1.05
  };
}

export function runConditionalUncertaintyCalibrationRefinement(agent, {
  trainingSeeds = Array.from({ length: 32 }, (_, i) => 19500 + i),
  alignmentSeeds = Array.from({ length: 16 }, (_, i) => 19600 + i),
  countPerCell = 800,
  calibrationSeedBase = 21000,
  validationSeedBase = 31000,
  testSeedBase = 41000,
  steps = 80,
  horizon = 6,
  gamma = 0.85,
  targetCoverage = 0.9,
  minCalibrationSamples = 700,
  minTestSamples = 700
} = {}) {
  const frozenTrain = collectMultiStepValueExperience(agent, {
    seeds: trainingSeeds, steps, horizon, gamma, sensorVariant: "base"
  });
  const production = new MultiStepActionValueModel(frozenTrain);
  const goal = agent.encode(observeWorld([0, 0], "base"));
  const candidate = new FrozenGoalRelativeModel(frozenTrain, { goal, ridge: 0.1 });
  const alignment = fitAffine(collectAlignmentPairs(agent, alignmentSeeds, steps));

  const calibrationRows = collectStratifiedPartition(agent, {
    countPerCell, seedBase: calibrationSeedBase, align: alignment, goal, horizon, gamma
  });
  const validationRows = collectStratifiedPartition(agent, {
    countPerCell: Math.max(100, Math.floor(countPerCell / 4)),
    seedBase: validationSeedBase, align: alignment, goal, horizon, gamma
  });
  const testRows = collectStratifiedPartition(agent, {
    countPerCell, seedBase: testSeedBase, align: alignment, goal, horizon, gamma
  });

  const productionCalibration = fitCellCalibration(
    calibrationRecords(production, calibrationRows, goal),
    { targetCoverage, minCalibrationSamples, requestedSamplesPerCell: countPerCell }
  );
  const candidateCalibration = fitCellCalibration(
    calibrationRecords(candidate, calibrationRows, goal),
    { targetCoverage, minCalibrationSamples, requestedSamplesPerCell: countPerCell }
  );
  const productionTest = evaluate(production, testRows, goal, productionCalibration, { minTestSamples, requestedSamplesPerCell: countPerCell });
  const candidateTest = evaluate(candidate, testRows, goal, candidateCalibration, { minTestSamples, requestedSamplesPerCell: countPerCell });
  const validationPerCell = Math.max(100, Math.floor(countPerCell / 4));
  const productionValidation = evaluate(production, validationRows, goal, productionCalibration, { minTestSamples: 1, requestedSamplesPerCell: validationPerCell });
  const candidateValidation = evaluate(candidate, validationRows, goal, candidateCalibration, { minTestSamples: 1, requestedSamplesPerCell: validationPerCell });
  const productionGates = gates(productionTest, { minTestSamples, minCalibrationSamples });
  const candidateGates = gates(candidateTest, { minTestSamples, minCalibrationSamples });

  return {
    experiment: "SPRINT-1.1.5-E1.2.1 conditional calibration refinement",
    protocol: {
      trainingSeeds,
      alignmentSeeds,
      calibrationSeedBase,
      validationSeedBase,
      testSeedBase,
      countPerActionRegionCell: countPerCell,
      requestedCalibrationSamples: calibrationRows.length,
      requestedValidationSamples: validationRows.length,
      requestedUntouchedTestSamples: testRows.length,
      seedStreamsDisjoint: new Set([calibrationSeedBase, validationSeedBase, testSeedBase]).size === 3,
      modelParametersChanged: false,
      estimatorFeaturesChanged: false,
      plannerChanged: false,
      actionSelectionChanged: false,
      hiddenSimulatorStateUsedByLearner: false,
      stateInitialization: "Region-stratified from the original bounded initial-state distribution; the experiment harness conditions on encoded base-latent region, while estimators receive only encoded observations.",
      actionSampling: "Each cell fixes the first action; subsequent horizon actions are exploratory and seeded.",
      target: "Six-step discounted cumulative base-latent goal-distance reduction, gamma 0.85.",
      regionBoundaries: { near: "radius < 0.5", middle: "0.5 <= radius < 1.0", far: "radius >= 1.0" },
      confidenceInterval: "95% Wilson interval for held-out coverage; point estimates alone do not determine pass/fail."
    },
    samples: {
      training: frozenTrain.length,
      alignmentPairs: alignmentSeeds.length * steps,
      calibrationRequested: calibrationRows.length,
      validationRequested: validationRows.length,
      untouchedTestRequested: testRows.length
    },
    frozenModels: {
      production: production.diagnostics(),
      candidate: candidate.diagnostics()
    },
    calibration: {
      production: productionCalibration,
      candidate: candidateCalibration
    },
    validation: {
      production: productionValidation,
      candidate: candidateValidation
    },
    test: {
      production: productionTest,
      candidate: candidateTest
    },
    gates: {
      production: productionGates,
      candidate: candidateGates,
      pass: Object.values(productionGates).every(Boolean) &&
        Object.values(candidateGates).every(Boolean)
    },
    limitations: [
      "This is a conditional, region-stratified synthetic evaluation; aggregate metrics are not representative of the natural state-frequency distribution.",
      "The affine sensor map is reconstructed from paired synthetic observations and does not establish unpaired or nonlinear sensor robustness.",
      "The frozen estimators are reconstructed from E1.1 training data; no model, feature, support or policy parameter is tuned.",
      "A passing calibration gate does not establish improved policy outcomes; E2 shadow evaluation and E3 paired policy evaluation remain separate."
    ]
  };
}
